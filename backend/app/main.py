import asyncio
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import anyio
import httpx
from fastapi import FastAPI, Query, Request
from fastapi import Path as ApiPath
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from .config import Settings
from .egress import GuardedProxy
from .errors import ApiError
from .http_client import open_public_stream, public_client
from .jobs import Jobs
from .middleware import LimitsMiddleware
from .responses import ManagedStreamingResponse
from .security import check_public_url, clean_url, detect_platform

JobId = Annotated[str, ApiPath(pattern=r"^[A-Za-z0-9_-]{43}$")]


class UrlRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    url: str = Field(min_length=1, max_length=4096)


class AnalyzeRequest(UrlRequest):
    authorized: StrictBool


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    jobs = Jobs(settings)

    @asynccontextmanager
    async def lifespan(app):
        async def sweep():
            while True:
                await asyncio.sleep(5)
                jobs.purge()

        sweeper = asyncio.create_task(sweep())
        try:
            yield
        finally:
            sweeper.cancel()
            await asyncio.gather(sweeper, return_exceptions=True)
            await jobs.close()

    app = FastAPI(
        title="DOWNLY API",
        version="0.2.0",
        lifespan=lifespan,
        docs_url="/api/docs" if settings.environment != "production" else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if settings.environment != "production" else None,
    )
    app.state.jobs = jobs
    app.state.settings = settings
    app.add_middleware(LimitsMiddleware, settings=settings)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
        expose_headers=["Retry-After"],
        allow_credentials=False,
    )

    @app.exception_handler(ApiError)
    async def api_error(request: Request, exc: ApiError):
        return JSONResponse(
            {"error": exc.payload()},
            status_code=exc.status,
            headers={"Retry-After": "10"} if exc.status in (429, 503) else {},
        )

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError):
        # Don't reflect submitted URLs/credentials in validation errors.
        return JSONResponse({"error": ApiError("invalid_request").payload()}, status_code=422)

    @app.exception_handler(Exception)
    async def server_error(request: Request, exc: Exception):
        return JSONResponse({"error": ApiError("temporary_error").payload()}, status_code=500)

    @app.get("/api/health")
    async def health():
        return {"status": "ok", "service": "downly-api", "version": "0.2.0"}

    async def public_url(value: str) -> str:
        try:
            return await asyncio.wait_for(
                asyncio.to_thread(check_public_url, value), settings.socket_timeout_seconds
            )
        except TimeoutError:
            raise ApiError("temporary_error", 503) from None

    @app.post("/api/validate-url")
    async def validate_url(body: UrlRequest):
        normalized = await public_url(body.url)
        try:
            platform = detect_platform(normalized)
        except ApiError:
            platform = None
        return {
            "valid": True,
            "url": normalized,
            "platform": platform,
            "supported": platform is not None,
        }

    @app.post("/api/detect-platform")
    async def platform(body: UrlRequest):
        normalized = clean_url(body.url)
        detected = detect_platform(normalized)
        await public_url(normalized)
        return {"platform": detected, "url": normalized}

    @app.post("/api/analyze", status_code=202)
    async def analyze(body: AnalyzeRequest):
        if not body.authorized:
            raise ApiError("unauthorized_download", 403)
        normalized = clean_url(body.url)
        detected = detect_platform(normalized)
        await public_url(normalized)
        job = jobs.create(normalized, detected)
        return {
            "jobId": job.id,
            "status": job.status,
            "pollAfterMs": 1000,
            "expiresInSeconds": settings.job_ttl_seconds,
        }

    @app.get("/api/jobs/{job_id}")
    async def job_status(job_id: JobId):
        job = jobs.get(job_id)
        return {
            "jobId": job.id,
            "status": job.status,
            "error": job.error,
            "result": job.result if job.status == "succeeded" else None,
            "expiresInSeconds": max(0, int(job.expires - time.monotonic())),
        }

    @app.get("/api/download-options")
    async def download_options(job_id: Annotated[str, Query(pattern=r"^[A-Za-z0-9_-]{43}$")]):
        job = jobs.get(job_id)
        return {
            "jobId": job.id,
            "formats": jobs.options(job),
            "expiresInSeconds": max(0, int(job.expires - time.monotonic())),
        }

    @app.get("/api/download/{job_id}/{format_id}")
    async def download(job_id: JobId, format_id: Annotated[str, ApiPath(pattern=r"^\d{1,2}$")]):
        job = jobs.get(job_id)
        jobs.options(job)  # Check terminal success before using stored formats.
        fmt = next((fmt for fmt in job.formats if fmt["id"] == format_id), None)
        if not fmt:
            raise ApiError("format_not_found", 404)
        if jobs.downloads >= settings.max_concurrent_downloads:
            raise ApiError("server_busy", 503)
        jobs.downloads += 1
        proxy = GuardedProxy(
            max_bytes=settings.max_file_bytes + 1024 * 1024,
            timeout=settings.download_timeout_seconds,
            socket_timeout=settings.socket_timeout_seconds,
        )
        client = None
        response = None
        released = False

        async def release():
            nonlocal released
            if released:
                return
            released = True
            try:
                if response is not None:
                    await response.aclose()
            finally:
                try:
                    if client is not None:
                        await client.aclose()
                finally:
                    try:
                        if hasattr(proxy, "server"):
                            proxy.__exit__()
                    finally:
                        jobs.downloads -= 1

        try:
            proxy.__enter__()
            client = public_client(
                proxy.url,
                settings.socket_timeout_seconds,
                job.url,
                fmt.get("user_agent", "DOWNLY/0.2"),
            )
            # No upstream cookie jar or browser/session credentials. A source needing them fails.
            response = await open_public_stream(client, "GET", fmt["upstream_url"])
            if response.status_code in (401, 403):
                raise ApiError("restricted_content", 403)
            if response.status_code != 200:
                raise ApiError("source_expired", 502)
            if response.headers.get("content-encoding", "identity").lower() != "identity":
                raise ApiError("source_expired", 502)
            content_type = response.headers.get("content-type", "").split(";")[0].strip().lower()
            if content_type not in (
                "video/mp4",
                "video/webm",
                "video/quicktime",
                "application/octet-stream",
            ):
                raise ApiError("source_expired", 502)
            try:
                length = int(response.headers.get("content-length", "0"))
            except ValueError:
                length = 0
            if length <= 0:
                raise ApiError("source_expired", 502)
            if length > settings.max_file_bytes:
                raise ApiError("file_too_large", 413)
            # Drop any Set-Cookie values accepted during redirects; never use on another request.
            client.cookies.clear()
        except BaseException as exc:
            with anyio.CancelScope(shield=True):
                await release()
            if isinstance(exc, httpx.HTTPError):
                raise ApiError("source_expired", 502) from None
            raise

        async def stream():
            total = 0
            try:
                async with asyncio.timeout(settings.download_timeout_seconds):
                    async for chunk in response.aiter_raw():
                        total += len(chunk)
                        if total > min(settings.max_file_bytes, length):
                            raise OSError("Source exceeded declared size")
                        yield chunk
            except (httpx.HTTPError, TimeoutError):
                # Headers may already be sent: terminate rather than fabricate a valid file.
                raise OSError("Download interrupted or transfer time limit exceeded") from None

        return ManagedStreamingResponse(
            stream(),
            release=release,
            media_type=content_type,
            headers={
                "Content-Length": str(length),
                "Content-Disposition": f'attachment; filename="downly-{format_id}.{fmt["container"]}"',
            },
        )

    if settings.serve_frontend:
        dist = Path(__file__).resolve().parents[2] / "dist"
        if not dist.is_dir():
            raise RuntimeError("Build the frontend before enabling DOWNLY_SERVE_FRONTEND")

        # Register API fallback before mounting the static site.
        @app.api_route("/api/{path:path}", methods=["GET", "POST"])
        async def api_not_found(path: str):
            return JSONResponse(
                {"error": {"code": "not_found", "message": "API endpoint not found."}},
                status_code=404,
            )

        app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
    return app


app = create_app()
