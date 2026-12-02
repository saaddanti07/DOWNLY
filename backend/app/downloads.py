"""Strict media headers and bounded, exact-length streaming. Never stores media."""

import asyncio
import re

from .errors import ApiError

CHUNK_BYTES = 64 * 1024
MIME_TYPES = {
    "mp4": "video/mp4",
    "webm": "video/webm",
    "mov": "video/quicktime",
}


def media_headers(response, container: str, max_bytes: int) -> tuple[int, str]:
    if response.status_code in (401, 403, 451):
        raise ApiError("restricted_content", 403)
    if response.status_code in (429, 500, 502, 503, 504):
        raise ApiError("temporary_error", 503)
    if response.status_code != 200 or "content-range" in response.headers:
        raise ApiError("source_expired", 502)
    if response.headers.get("content-encoding", "identity").strip().lower() != "identity":
        raise ApiError("source_expired", 502)
    mime = MIME_TYPES.get(container)
    supplied = response.headers.get("content-type", "").split(";")[0].strip().lower()
    if not mime or supplied not in (mime, "application/octet-stream"):
        raise ApiError("source_expired", 502)
    return declared_length(response.headers, max_bytes), mime


def declared_length(headers, max_bytes: int) -> int:
    values = headers.get_list("content-length")
    # Reject ambiguous/duplicate/signed/exponent/comma-separated lengths and chunked framing.
    if (
        len(values) != 1
        or not re.fullmatch(r"[0-9]{1,12}", values[0])
        or "transfer-encoding" in headers
    ):
        raise ApiError("source_expired", 502)
    length = int(values[0])
    if length <= 0:
        raise ApiError("source_expired", 502)
    if length > max_bytes:
        raise ApiError("file_too_large", 413)
    return length


async def exact_stream(response, length: int, max_bytes: int, deadline: float):
    received = 0
    # Retain ONE byte until EOF is verified. Even a late upstream failure after the
    # advertised number of bytes cannot look like a completed attachment to a client.
    tail = b""
    async with asyncio.timeout_at(deadline):
        async for chunk in response.aiter_raw(chunk_size=CHUNK_BYTES):
            received += len(chunk)
            if received > min(length, max_bytes):
                raise OSError("Upstream exceeded the permitted byte count")
            chunk = tail + chunk
            if len(chunk) > 1:
                yield chunk[:-1]
            tail = chunk[-1:]
        if received != length:
            raise OSError("Upstream transfer was incomplete")
        if tail:
            yield tail
