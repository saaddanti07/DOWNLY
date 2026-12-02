import asyncio
import json
import os
import sys
from pathlib import Path

import httpx

from .config import Settings
from .egress import GuardedProxy
from .errors import MESSAGES, ApiError
from .http_client import open_public_stream, public_client
from .security import check_public_url


async def extract(url: str, settings: Settings) -> dict:
    with GuardedProxy(
        max_bytes=settings.max_metadata_bytes,
        timeout=settings.analysis_timeout_seconds,
        socket_timeout=settings.socket_timeout_seconds,
    ) as proxy:
        # -I ignores PYTHONPATH/user-site; use an absolute script and no plugin discovery.
        process = await asyncio.create_subprocess_exec(
            sys.executable,
            "-I",
            str(Path(__file__).with_name("extract_worker.py")),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            env={"PATH": os.defpath, "PYTHONDONTWRITEBYTECODE": "1"},
            limit=2 * 1024 * 1024,
        )
        request = json.dumps(
            {
                "url": url,
                "proxy_url": proxy.url,
                "proxy_port": proxy.port,
                "socket_timeout": settings.socket_timeout_seconds,
            }
        ).encode()
        try:
            stdout, _ = await asyncio.wait_for(
                process.communicate(request), settings.analysis_timeout_seconds
            )
        except TimeoutError:
            raise ApiError("processing_timeout", 504) from None
        finally:
            if process.returncode is None:
                process.kill()
            await process.wait()
        if proxy.blocked_code:
            raise ApiError(proxy.blocked_code, 422)
        if process.returncode or len(stdout) > 1024 * 1024:
            raise ApiError("processing_failed", 502)
        try:
            info = json.loads(stdout)
        except (ValueError, TypeError):
            raise ApiError("processing_failed", 502) from None
        if info.get("error"):
            code = info["error"] if info["error"] in MESSAGES else "processing_failed"
            raise ApiError(code, 403 if code == "restricted_content" else 502)
        return info


async def eligible_formats(info: dict, settings: Settings) -> list[dict]:
    if (
        info.get("has_drm")
        or info.get("availability") not in (None, "public")
        or (info.get("age_limit") or 0) >= 18
    ):
        raise ApiError("restricted_content", 403)
    if info.get("is_live") or info.get("live_status") in ("is_live", "is_upcoming", "post_live"):
        raise ApiError("restricted_content", 403)
    duration = info.get("duration")
    if not isinstance(duration, (float, int)) or duration <= 0:
        raise ApiError("no_formats", 422)
    if duration > settings.max_duration_seconds:
        raise ApiError("file_too_large", 413)
    formats = []
    seen = set()
    probes = 0
    for fmt in info.get("formats", []):
        url = fmt.get("url")
        size = fmt.get("filesize")
        user_agent = fmt.get("user_agent")
        if not (
            isinstance(user_agent, str)
            and 1 <= len(user_agent) <= 512
            and all(32 <= ord(char) < 127 for char in user_agent)
        ):
            user_agent = "DOWNLY/0.2"
        # No manifests, fragments, DRM, separate tracks, unknown-size/oversized files.
        if (
            not isinstance(url, str)
            or fmt.get("has_drm")
            or fmt.get("fragments")
            or fmt.get("protocol") not in ("http", "https")
            or fmt.get("vcodec") in (None, "none")
            or fmt.get("acodec") in (None, "none")
            or fmt.get("ext") not in ("mp4", "webm", "mov")
            or url in seen
        ):
            continue
        try:
            url = await asyncio.to_thread(check_public_url, url)
        except ApiError:
            continue
        if not isinstance(size, (int, float)) or size <= 0:
            if probes >= 8:
                continue
            probes += 1
            # Real HEAD probe; never invent filesize or start a media download for analysis.
            try:
                with GuardedProxy(
                    max_bytes=256 * 1024,
                    timeout=settings.socket_timeout_seconds,
                    socket_timeout=settings.socket_timeout_seconds,
                ) as proxy:
                    async with public_client(
                        proxy.url, settings.socket_timeout_seconds, url, user_agent
                    ) as client:
                        head = await open_public_stream(client, "HEAD", url)
                        try:
                            if head.status_code != 200:
                                continue
                            size = int(head.headers.get("content-length", "0"))
                        finally:
                            await head.aclose()
            except (OSError, ValueError, httpx.HTTPError):
                continue
        if not 0 < size <= settings.max_file_bytes:
            continue
        seen.add(url)
        height = fmt.get("height")
        height = int(height) if isinstance(height, (float, int)) and 0 < height < 20000 else None
        formats.append(
            {
                "id": str(len(formats)),
                "container": fmt["ext"],
                "quality": f"{height}p" if height else None,
                "sizeBytes": int(size),
                "label": f"{fmt['ext'].upper()} · {height or 'original'}{'p' if height else ''}",
                "upstream_url": url,
                "user_agent": user_agent,
            }
        )
        if len(formats) >= 20:
            break
    if not formats:
        raise ApiError("no_formats", 422)
    return formats
