"""Transport fixtures only: not evidence that any social platform works."""

import asyncio
import time

import httpx
import pytest

from app.downloads import CHUNK_BYTES, exact_stream, media_headers
from app.errors import ApiError
from app.jobs import Job
from app.responses import ManagedStreamingResponse


def response(data=b"abc", length="3", **headers):
    return httpx.Response(
        200,
        stream=httpx.ByteStream(data),
        headers={"Content-Type": "video/mp4", "Content-Length": length, **headers},
    )


async def collect(resp, length):
    return b"".join(
        [chunk async for chunk in exact_stream(resp, length, 1024**2, time.monotonic() + 2)]
    )


async def test_exact_stream_bounded_chunks_and_final_byte():
    data = b"x" * (CHUNK_BYTES * 3 + 7)
    chunks = [
        chunk
        async for chunk in exact_stream(response(data), len(data), 1024**2, time.monotonic() + 2)
    ]
    assert b"".join(chunks) == data
    assert all(0 < len(chunk) <= CHUNK_BYTES for chunk in chunks)
    assert chunks[-1] == b"x"


@pytest.mark.parametrize("data,length", [(b"ab", 3), (b"abcd", 3), (b"", 3)])
async def test_short_empty_and_oversized_bodies_fail(data, length):
    with pytest.raises(OSError):
        await collect(response(data), length)


async def test_late_upstream_error_cannot_emit_complete_attachment():
    class Broken(httpx.AsyncByteStream):
        async def __aiter__(self):
            yield b"x" * CHUNK_BYTES
            raise httpx.ReadError("sensitive upstream error")

    received = []
    resp = httpx.Response(200, stream=Broken())
    with pytest.raises(httpx.ReadError):
        async for chunk in exact_stream(resp, CHUNK_BYTES, 1024**2, time.monotonic() + 2):
            received.append(chunk)
    assert sum(map(len, received)) < CHUNK_BYTES


@pytest.mark.parametrize("length", ["", "0", "-1", "+3", "3.0", "3, 3", "1e3", "9" * 13])
def test_bad_content_lengths(length):
    with pytest.raises(ApiError):
        media_headers(response(length=length), "mp4", 1000)


def test_duplicate_length_and_ambiguous_framing_rejected():
    resp = response()
    resp.headers = httpx.Headers(
        [("Content-Type", "video/mp4"), ("Content-Length", "3"), ("Content-Length", "3")]
    )
    with pytest.raises(ApiError):
        media_headers(resp, "mp4", 1000)
    with pytest.raises(ApiError):
        media_headers(response(**{"Transfer-Encoding": "chunked"}), "mp4", 1000)


@pytest.mark.parametrize(
    "headers",
    [
        {"Content-Type": "text/html"},
        {"Content-Type": "video/webm"},
        {"Content-Encoding": "gzip"},
        {"Content-Range": "bytes 0-2/3"},
    ],
)
def test_unexpected_upstream_headers_rejected(headers):
    with pytest.raises(ApiError):
        media_headers(response(**headers), "mp4", 1000)


def test_mime_is_canonical_and_size_limit_is_enforced():
    assert media_headers(response(**{"Content-Type": "application/octet-stream"}), "mp4", 3) == (
        3,
        "video/mp4",
    )
    with pytest.raises(ApiError, match="file_too_large"):
        media_headers(response(), "mp4", 2)


@pytest.mark.parametrize(
    "status,code",
    [
        (401, "restricted_content"),
        (403, "restricted_content"),
        (451, "restricted_content"),
        (429, "temporary_error"),
        (503, "temporary_error"),
        (206, "source_expired"),
        (404, "source_expired"),
    ],
)
def test_upstream_statuses(status, code):
    resp = response()
    resp.status_code = status
    with pytest.raises(ApiError, match=code):
        media_headers(resp, "mp4", 1000)


async def test_whole_response_deadline_includes_slow_client_send():
    released = []

    async def body():
        yield b"x"

    async def release():
        released.append(True)

    async def send(message):
        await asyncio.sleep(60)

    async def receive():
        await asyncio.sleep(60)

    managed = ManagedStreamingResponse(body(), release=release, deadline=time.monotonic() + 0.02)
    with pytest.raises(TimeoutError):
        await managed({"type": "http", "asgi": {"spec_version": "2.4"}}, receive, send)
    assert released == [True]


@pytest.fixture
def completed_job(app, transport_permission):
    job = Job(
        "a" * 43,
        "https://youtube.com/watch?v=fixture",
        "youtube",
        time.monotonic() + 60,
        status="succeeded",
        formats=[
            {
                "id": "0",
                "container": "mp4",
                "quality": "360p",
                "sizeBytes": 3,
                "label": "Transport fixture",
                "upstream_url": "https://cdn.example.org/file.mp4",
            }
        ],
    )
    app.state.jobs.items[job.id] = job
    return job


@pytest.mark.parametrize("data", [b"ab", b"abcd"])
def test_route_aborts_bad_body_and_releases_every_resource(
    client, completed_job, monkeypatch, data
):
    closed = []

    class Body(httpx.AsyncByteStream):
        async def __aiter__(self):
            yield data

        async def aclose(self):
            closed.append(True)

    async def upstream(request):
        return httpx.Response(
            200, stream=Body(), headers={"Content-Type": "video/mp4", "Content-Length": "3"}
        )

    monkeypatch.setattr(
        "app.main.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(upstream)),
    )
    with pytest.raises(OSError):
        client.get(f"/api/download/{completed_job.id}/0")
    assert closed
    assert client.app.state.jobs.downloads == 0
    assert not client.app.state.jobs.transfers


async def test_duplicate_and_concurrent_download_admission(app, completed_job, monkeypatch):
    app.state.settings.max_concurrent_downloads = 1
    completed_job.formats.append({**completed_job.formats[0], "id": "1"})
    entered = asyncio.Event()
    finish = asyncio.Event()

    class Body(httpx.AsyncByteStream):
        async def __aiter__(self):
            entered.set()
            await finish.wait()
            yield b"abc"

    async def upstream(request):
        return httpx.Response(
            200, stream=Body(), headers={"Content-Type": "video/mp4", "Content-Length": "3"}
        )

    monkeypatch.setattr(
        "app.main.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(upstream)),
    )
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        first = asyncio.create_task(client.get(f"/api/download/{completed_job.id}/0"))
        await asyncio.wait_for(entered.wait(), 2)
        try:
            duplicate = await client.get(f"/api/download/{completed_job.id}/0")
            assert duplicate.status_code == 409
            assert duplicate.json()["error"]["code"] == "download_in_progress"
            full = await client.get(f"/api/download/{completed_job.id}/1")
            assert full.status_code == 503
        finally:
            finish.set()
            assert (await first).content == b"abc"
    assert app.state.jobs.downloads == 0
