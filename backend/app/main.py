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
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import Settings
from .downloads import exact_stream, media_headers
from .egress import GuardedProxy
from .errors import ApiError
from .http_client import open_public_stream, public_client
from .integrations import capabilities, reauthorize, recognize
from .jobs import Jobs
from .middleware import LimitsMiddleware, SecurityHeadersMiddleware, security_headers
from .resolver import PublicResolver
from .responses import ManagedStreamingResponse
from .security import clean_url, detect_platform

JobId = Annotated[str, ApiPath(pattern=r"^[A-Za-z0-9_-]{43}$")]


class UrlRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    url: str = Field(min_length=1, max_length=4096)


class AnalyzeRequest(UrlRequest):
    authorized: StrictBool


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    resolver = PublicResolver()
    jobs = Jobs(settings, resolver)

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
            try:
                await jobs.close()
            finally:
                resolver.close()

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

    app.add_middleware(SecurityHeadersMiddleware, production=settings.environment == "production")

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException):
        code = {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "invalid_request")
        return JSONResponse(
            {"error": ApiError(code).payload()}, status_code=exc.status_code, headers=exc.headers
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
        return JSONResponse(
            {"error": ApiError("server_error").payload()},
            status_code=500,
            headers=security_headers(settings.environment == "production", True),
        )

    @app.get("/api/health")
    async def health():
        if jobs.closing:
            return JSONResponse(
                {"status": "shutting_down", "service": "downly-api"}, status_code=503
            )
        return {
            "status": "ok",
            "service": "downly-api",
            "version": "0.2.0",
            "releaseChannel": "beta",
        }

    async def public_url(value: str) -> str:
        return await resolver.check(value, settings.socket_timeout_seconds)

    @app.get("/api/platforms")
    async def platforms():
        return {"platforms": capabilities(settings)}

    @app.post("/api/platform-capabilities")
    async def platform_capabilities(body: UrlRequest):
        adapter, ref = recognize(body.url)
        result = next(
            item for item in capabilities(settings) if item["platform"] == adapter.platform
        )
        return {
            **result,
            "urlRecognized": True,
            "requiresOfficialResolution": ref.content_id is None,
            "downloadPermitted": False,
            "permissionStatus": "not_checked",
        }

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
        adapter, ref = recognize(body.url)
        normalized = ref.url
        await public_url(normalized)
        job = jobs.create(normalized, adapter.platform)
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
        # Grants can be revoked after analysis. Re-read before any transfer is admitted.
        approved_hosts = await reauthorize(job.url, fmt["upstream_url"], settings)
        jobs.get(job_id)  # Authorization awaits I/O; expiry may have occurred meanwhile.
        jobs.acquire_download(job_id, format_id)
        deadline = time.monotonic() + settings.download_timeout_seconds
        proxy = GuardedProxy(
            # Wire cap includes bounded TLS overhead; payload cap remains unchanged.
            max_bytes=settings.max_file_bytes + 1024 * 1024 + settings.max_file_bytes // 256,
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
                            await proxy.__aexit__()
                    finally:
                        jobs.release_download(job_id, format_id)

        try:
            proxy.__enter__()
            client = public_client(
                proxy.url,
                settings.socket_timeout_seconds,
                None,  # Independent originals need no platform/signed URL in Referer.
                fmt.get("user_agent", "DOWNLY/0.3"),
            )
            # No upstream cookie jar or browser/session credentials. A source needing them fails.
            async with asyncio.timeout_at(deadline):
                response = await open_public_stream(
                    client, "GET", fmt["upstream_url"], allowed_hosts=approved_hosts
                )
            length, content_type = media_headers(
                response, fmt["container"], settings.max_file_bytes
            )
        except BaseException as exc:
            with anyio.CancelScope(shield=True):
                await release()
            if isinstance(exc, TimeoutError):
                raise ApiError("processing_timeout") from None
            if isinstance(exc, httpx.HTTPError):
                raise ApiError("source_expired", 502) from None
            raise

        async def stream():
            try:
                async for chunk in exact_stream(
                    response, length, settings.max_file_bytes, deadline
                ):
                    yield chunk
            except (httpx.HTTPError, TimeoutError):
                # Headers may already be sent: terminate rather than fabricate a valid file.
                raise OSError("Download interrupted or transfer time limit exceeded") from None

        return ManagedStreamingResponse(
            stream(),
            release=release,
            deadline=deadline,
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
