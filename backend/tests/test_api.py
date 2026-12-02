import asyncio
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.errors import ApiError
from app.main import create_app

URL = "https://www.youtube.com/watch?v=Abcdef_12-3"
# Contract data only; not an alternative production extractor or demo endpoint.
INFO = {
    "title": "Contract fixture",
    "duration": 12,
    "availability": "public",
    "formats": [
        {
            "format_id": "18",
            "url": "https://public-cdn.example.org/media.mp4",
            "ext": "mp4",
            "protocol": "https",
            "vcodec": "avc1",
            "acodec": "mp4a",
            "filesize": 1024,
            "height": 360,
        }
    ],
}


def test_health_is_actual_backend(client):
    assert client.get("/api/health").json()["status"] == "ok"


@pytest.mark.parametrize(
    "body",
    [
        None,
        {},
        {"url": 42},
        {"url": "x", "password": "secret"},
        {"url": "x", "cookies": "session"},
        {"url": "x" * 4097},
        {"url": "x", "authorized": True},
    ],
)
def test_body_validation_does_not_reflect_sensitive_input(client, body):
    response = client.post("/api/validate-url", json=body)
    assert response.status_code in (415, 422)
    assert "secret" not in response.text and "session" not in response.text


def test_url_endpoints(client, public_dns):
    result = client.post("/api/validate-url", json={"url": URL})
    assert result.status_code == 200 and result.json()["supported"]
    assert result.json()["platform"] == "youtube"
    unsupported = client.post("/api/validate-url", json={"url": "https://vimeo.com/123"})
    assert unsupported.json()["supported"] is False
    assert client.post("/api/detect-platform", json={"url": URL}).json()["platform"] == "youtube"
    response = client.post("/api/detect-platform", json={"url": "https://vimeo.com/123"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "unsupported_platform"


@pytest.mark.parametrize("authorized", [None, "true", 1, False])
def test_permission_required_and_strict(client, authorized):
    response = client.post("/api/analyze", json={"url": URL, "authorized": authorized})
    assert response.status_code in (403, 422)


def test_restricted_urls_never_create_jobs(client):
    response = client.post(
        "/api/analyze", json={"url": "http://127.0.0.1/secrets", "authorized": True}
    )
    assert response.status_code == 422
    assert not client.app.state.jobs.items


def test_request_body_limits_and_content_type(client):
    assert (
        client.post(
            "/api/analyze", content=b"x" * 9000, headers={"content-type": "application/json"}
        ).status_code
        == 413
    )
    assert client.post("/api/analyze", content="url=x").status_code == 415
    assert (
        client.post(
            "/api/analyze", content="{", headers={"content-type": "application/json"}
        ).status_code
        == 422
    )


def wait_for_job(client, job_id):
    for _ in range(100):
        response = client.get("/api/jobs/" + job_id)
        if response.json()["status"] in ("succeeded", "failed"):
            return response.json()
        time.sleep(0.01)
    pytest.fail("job failed to settle")


def test_full_job_and_real_stream_route_contract(
    client, public_dns, monkeypatch, transport_permission
):
    async def fixture_extract(url, settings):
        return INFO

    monkeypatch.setattr("app.jobs.analyze", fixture_extract)
    response = client.post("/api/analyze", json={"url": URL, "authorized": True})
    assert response.status_code == 202
    job_id = response.json()["jobId"]
    assert len(job_id) == 43
    job = wait_for_job(client, job_id)
    assert job["status"] == "succeeded"
    assert "upstream_url" not in str(job)
    options = client.get("/api/download-options", params={"job_id": job_id})
    fmt = options.json()["formats"][0]
    assert fmt["url"] == f"/api/download/{job_id}/0"
    assert "public-cdn" not in options.text
    assert options.headers["cache-control"] == "no-store"

    async def upstream(request):
        assert request.url.host == "public-cdn.example.org"
        assert "cookie" not in request.headers
        return httpx.Response(
            200,
            stream=httpx.ByteStream(b"fixture media bytes"),
            headers={"content-type": "video/mp4", "content-length": "19"},
        )

    monkeypatch.setattr(
        "app.main.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(upstream)),
    )
    file = client.get(fmt["url"])
    assert file.status_code == 200
    assert file.content == b"fixture media bytes"
    assert file.headers["content-disposition"].startswith("attachment;")
    assert client.app.state.jobs.downloads == 0


def test_integration_errors_are_real_job_failures(client, public_dns, monkeypatch):
    async def fail(url, settings):
        raise ApiError("restricted_content", 403)

    monkeypatch.setattr("app.jobs.analyze", fail)
    job_id = client.post("/api/analyze", json={"url": URL, "authorized": True}).json()["jobId"]
    result = wait_for_job(client, job_id)
    assert result["status"] == "failed"
    assert result["error"]["code"] == "restricted_content"
    assert result["result"] is None
    assert client.get("/api/download-options", params={"job_id": job_id}).status_code == 403


def test_job_not_ready_expiry_and_unknown_id(client, public_dns, monkeypatch):
    async def slow(url, settings):
        await asyncio.sleep(60)

    monkeypatch.setattr("app.jobs.analyze", slow)
    job_id = client.post("/api/analyze", json={"url": URL, "authorized": True}).json()["jobId"]
    assert client.get("/api/download-options", params={"job_id": job_id}).status_code == 409
    client.app.state.jobs.items[job_id].expires = time.monotonic() - 1
    assert client.get("/api/jobs/" + job_id).status_code == 404
    assert client.get("/api/jobs/" + "z" * 43).status_code == 404
    assert client.get("/api/jobs/not-a-token").status_code == 422


def test_analysis_capacity(client, public_dns, monkeypatch):
    async def slow(url, settings):
        await asyncio.sleep(60)

    monkeypatch.setattr("app.jobs.analyze", slow)
    for _ in range(2):
        assert client.post("/api/analyze", json={"url": URL, "authorized": True}).status_code == 202
    response = client.post("/api/analyze", json={"url": URL, "authorized": True})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "server_busy"


def test_rate_limit_ignores_spoofed_forwarding_headers(public_dns):
    app = create_app(Settings(_env_file=None, rate_requests_per_minute=1))
    with TestClient(app) as client:
        assert (
            client.post(
                "/api/detect-platform", json={"url": URL}, headers={"X-Forwarded-For": "8.8.8.8"}
            ).status_code
            == 200
        )
        limited = client.post(
            "/api/detect-platform", json={"url": URL}, headers={"X-Forwarded-For": "1.1.1.1"}
        )
        assert limited.status_code == 429
        assert limited.headers["retry-after"] == "60"
        assert client.get("/api/health").status_code == 200


def test_cors_not_wildcard(client):
    response = client.options(
        "/api/analyze",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in response.headers


def test_download_rechecks_content_length(client, public_dns, monkeypatch, transport_permission):
    async def fixture_extract(*args):
        return INFO

    monkeypatch.setattr("app.jobs.analyze", fixture_extract)
    job_id = client.post("/api/analyze", json={"url": URL, "authorized": True}).json()["jobId"]
    wait_for_job(client, job_id)

    async def too_large(request):
        return httpx.Response(
            200, headers={"content-type": "video/mp4", "content-length": str(2**30)}
        )

    monkeypatch.setattr(
        "app.main.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(too_large)),
    )
    response = client.get(f"/api/download/{job_id}/0")
    assert response.status_code == 413
    assert client.app.state.jobs.downloads == 0


async def test_stream_cleanup_runs_if_disconnect_precedes_body_iteration():
    from app.responses import ManagedStreamingResponse

    released = []

    async def body():
        yield b"data"

    async def release():
        released.append(True)

    async def disconnected_send(message):
        raise RuntimeError("client disconnected")

    async def receive():
        await asyncio.sleep(60)

    response = ManagedStreamingResponse(body(), release=release)
    with pytest.raises(RuntimeError, match="client disconnected"):
        await response(
            {"type": "http", "asgi": {"spec_version": "2.4"}}, receive, disconnected_send
        )
    assert released == [True]
