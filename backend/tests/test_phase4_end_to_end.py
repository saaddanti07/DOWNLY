"""Full app + real playable original, with ONLY the external HTTP/DNS boundary faked.

Run: python -m pytest -c backend/pyproject.toml backend/tests/test_phase4_end_to_end.py -v
Install backend/requirements-dev.txt first (includes the test-only FFmpeg binary).
No platform page/API/media is contacted. No permission, SSRF or redirect check is
removed. Public DNS answers are fixtures; HTTPX's external transport serves the
locally generated video while the real clients, adapters, grants and routes run.
This is not a live HTTPS/CDN, browser playback, Render or Android-device test.
"""

import hashlib
import importlib.util
import json
import os
import tempfile
import time
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.errors import ApiError
from app.integrations.catalog import Catalog
from app.main import create_app

SOURCE = "https://www.youtube.com/watch?v=DOWNLYTEST1"
MEDIA_HOST = "originals.example.org"
MEDIA = f"https://{MEDIA_HOST}/beta.mp4?token=TEST_ONLY_NOT_A_SECRET"
SPEC = importlib.util.spec_from_file_location(
    "beta_video", Path(__file__).resolve().parents[2] / "scripts/generate_beta_video.py"
)
video_tools = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(video_tools)


@pytest.fixture(scope="module")
def synthetic_original():
    with tempfile.TemporaryDirectory(prefix="downly-owned-beta-") as directory:
        path = Path(directory) / "synthetic.mp4"
        metadata = video_tools.generate(path)
        yield path, metadata
    assert not Path(directory).exists(), "Generated test original must be removed"


@pytest.fixture
def beta(tmp_path, synthetic_original, public_dns, monkeypatch):
    original, metadata = synthetic_original
    catalog = tmp_path / "private-grants.json"
    grant = {
        "platform": "youtube",
        "source_url": SOURCE,
        "media_url": MEDIA,
        "title": metadata["title"],
        "duration_seconds": metadata["durationSeconds"],
        "container": "mp4",
        "muxed_audio_video": True,
        "download_permitted": True,
        "audience": "public",
        "rights_basis": "creator_original",
        "rights_reference": "Synthetic pattern/tone explicitly designated for automated testing",
        "expires_at": int(time.time()) + 600,
    }
    catalog.write_text(json.dumps([grant]))  # Actual operator grant, not a mocked authorizer.
    state = {"mode": "normal", "requests": [], "closed": 0}

    class FileBody(httpx.AsyncByteStream):
        async def __aiter__(self):
            with original.open("rb") as source:
                while chunk := source.read(4096):
                    yield chunk
                    if state["mode"] == "short":
                        return
                if state["mode"] == "late_failure":
                    raise httpx.ReadError("Test interruption after advertised bytes")

        async def aclose(self):
            state["closed"] += 1

    async def external_transport(transport, request):
        # The real client's redirect helper must reject other hosts BEFORE send.
        assert request.url.host == MEDIA_HOST
        assert request.url.scheme == "https"
        assert not {"authorization", "cookie", "referer"}.intersection(request.headers)
        state["requests"].append(request.method)
        if state["mode"] == "redirect":
            return httpx.Response(
                302,
                request=request,
                headers={"Location": "https://unapproved.example.org/private.mp4"},
            )
        if state["mode"] == "unavailable":
            return httpx.Response(404, request=request)
        return httpx.Response(
            200,
            request=request,
            headers={"Content-Type": "video/mp4", "Content-Length": str(metadata["sizeBytes"])},
            stream=httpx.ByteStream(b"") if request.method == "HEAD" else FileBody(),
        )

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", external_transport)
    settings = Settings(
        _env_file=None,
        environment="production",
        serve_frontend=False,
        authorized_catalog_path=str(catalog),
        authorized_media_hosts=[MEDIA_HOST],
        rate_analyses_per_minute=100,
        rate_requests_per_minute=1000,
        rate_downloads_per_minute=100,
    )
    app = create_app(settings)
    with TestClient(app) as client:
        yield client, app, catalog, grant, state, original, metadata
        assert app.state.jobs.downloads == 0 and not app.state.jobs.transfers
    assert not app.state.jobs.items and not app.state.jobs.tasks
    assert app.state.jobs.closing
    # App operations must not leave media/temporary files beside the operator catalog.
    assert {p.name for p in tmp_path.iterdir()} == {catalog.name}
    catalog.unlink()
    assert not list(tmp_path.iterdir())


def poll(client, job_id):
    for _ in range(200):
        job = client.get(f"/api/jobs/{job_id}").json()
        if job["status"] in ("failed", "succeeded"):
            return job
        time.sleep(0.01)
    pytest.fail("Bounded test job did not settle")


def analyze(client, source=SOURCE):
    response = client.post("/api/analyze", json={"url": source, "authorized": True})
    assert response.status_code == 202
    job_id = response.json()["jobId"]
    return job_id, poll(client, job_id)


def ready(client):
    job_id, result = analyze(client)
    assert result["status"] == "succeeded", result
    options = client.get("/api/download-options", params={"job_id": job_id})
    assert options.status_code == 200
    return job_id, result, options.json()["formats"][0]


def test_operator_grant_validation_analysis_stream_bytecount_hash_and_playability(beta, tmp_path):
    client, app, _, grant, state, original, metadata = beta
    assert grant["platform"] == "youtube" and grant["source_url"] == SOURCE
    validation = client.post("/api/validate-url", json={"url": SOURCE})
    assert validation.status_code == 200 and validation.json()["supported"]
    job_id, result, fmt = ready(client)
    assert state["requests"] == ["HEAD"]  # Real original length, not a catalog filesize.
    assert result["result"]["title"] == metadata["title"]
    assert result["result"]["durationSeconds"] == 1.0
    assert fmt["sizeBytes"] == metadata["sizeBytes"]
    assert "token=" not in str(result) + str(fmt) and "rights_reference" not in str(result)
    response = client.get(fmt["url"])
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("video/mp4")
    assert response.headers["content-disposition"] == 'attachment; filename="downly-0.mp4"'
    assert len(response.content) == int(response.headers["content-length"]) == metadata["sizeBytes"]
    assert hashlib.sha256(response.content).hexdigest() == metadata["sha256"]
    assert response.content == original.read_bytes()
    assert state["requests"] == ["HEAD", "GET"] and state["closed"] == 1
    # Decode the RECEIVED file's audio/video all the way to EOF, not only its headers.
    with tempfile.TemporaryDirectory(prefix="downly-received-beta-") as directory:
        received = Path(directory) / "received.mp4"
        received.write_bytes(response.content)
        video_tools.verify(received)
    assert not Path(directory).exists()
    app.state.jobs.items[job_id].expires = time.monotonic() - 1
    assert client.get(f"/api/jobs/{job_id}").status_code == 404
    assert not app.state.jobs.items


@pytest.mark.parametrize(
    "change,code", [("expire", "authorization_expired"), ("revoke", "permission_required")]
)
def test_expired_and_revoked_grants_block_existing_and_new_jobs(beta, change, code):
    client, _, catalog, grant, state, _, _ = beta
    _, _, fmt = ready(client)
    grant["expires_at"] = 1
    catalog.write_text(json.dumps([grant] if change == "expire" else []))
    response = client.get(fmt["url"])
    assert response.status_code == 403 and response.json()["error"]["code"] == code
    _, result = analyze(client)
    assert result["status"] == "failed" and result["error"]["code"] == code
    assert result["result"] is None and state["requests"] == ["HEAD"]


@pytest.mark.parametrize(
    "url",
    ["https://www.youtube.com/watch?v=OTHERTEST01", "https://www.tiktok.com/@fixture/video/123"],
)
def test_unauthorized_source_identity_or_platform_never_fetches_media(beta, url):
    client, _, _, _, state, _, _ = beta
    _, result = analyze(client, url)
    assert result["status"] == "failed" and result["error"]["code"] == "permission_required"
    assert not state["requests"]


def test_invalid_private_and_arbitrary_media_source_urls_are_rejected(beta):
    client, _, _, _, state, _, _ = beta
    for url in ["not a url", "http://127.0.0.1/private", MEDIA]:
        assert client.post("/api/analyze", json={"url": url, "authorized": True}).status_code == 422
    assert client.post("/api/analyze", json={"url": SOURCE, "authorized": False}).status_code == 403
    assert not state["requests"]


@pytest.mark.parametrize("phase", ["analysis", "download"])
def test_redirect_to_unapproved_host_is_rejected_before_contact(beta, phase):
    client, _, _, _, state, _, _ = beta
    if phase == "download":
        _, _, fmt = ready(client)
    state["mode"] = "redirect"
    if phase == "analysis":
        _, result = analyze(client)
        assert result["status"] == "failed" and result["error"]["code"] == "permission_required"
        assert state["requests"] == ["HEAD"]
    else:
        response = client.get(fmt["url"])
        assert (
            response.status_code == 403
            and response.json()["error"]["code"] == "permission_required"
        )
        assert state["requests"] == ["HEAD", "GET"]


@pytest.mark.parametrize("failure", ["short", "late_failure"])
def test_interrupted_original_stream_is_not_success_and_releases_resources(beta, failure):
    client, app, _, _, state, _, _ = beta
    _, _, fmt = ready(client)
    state["mode"] = failure
    with pytest.raises(OSError):
        client.get(fmt["url"])
    assert app.state.jobs.downloads == 0 and not app.state.jobs.transfers
    assert state["closed"] == 1
    state["mode"] = "normal"
    assert client.get(fmt["url"]).status_code == 200  # Cleanup permits a real retry.


def test_unavailable_original_no_metadata_or_formats(beta):
    client, _, _, _, state, _, _ = beta
    state["mode"] = "unavailable"
    job_id, result = analyze(client)
    assert result["status"] == "failed" and result["result"] is None
    assert client.get("/api/download-options", params={"job_id": job_id}).status_code == 502


def test_health_is_liveness_and_reports_shutdown(beta):
    client, app, _, _, _, _, _ = beta
    assert client.get("/api/health").json()["releaseChannel"] == "beta"
    app.state.jobs.closing = True
    assert client.get("/api/health").status_code == 503


@pytest.mark.parametrize(
    "host",
    [
        "*.example.org",
        "example..org",
        "-bad.example.org",
        "https://example.org",
        "UPPER.example.org",
        "127.0.0.1",
    ],
)
def test_invalid_approved_host_configuration_fails_startup(host):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, authorized_media_hosts=[host])


def test_production_catalog_requires_absolute_path():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, environment="production", authorized_catalog_path="relative.json")


@pytest.mark.skipif(not hasattr(os, "mkfifo"), reason="Unix FIFO regression")
async def test_catalog_fifo_is_rejected_without_blocking(tmp_path):
    path = tmp_path / "not-a-regular-file"
    os.mkfifo(path)
    try:
        settings = Settings(
            _env_file=None, authorized_catalog_path=str(path), authorized_media_hosts=[MEDIA_HOST]
        )
        with pytest.raises(ApiError, match="integration_unavailable"):
            await Catalog(settings).load()
    finally:
        path.unlink()


async def test_secret_file_symlink_to_regular_catalog_is_supported(tmp_path):
    target = tmp_path / "actual.json"
    target.write_text("[]")
    link = tmp_path / "secret-file.json"
    link.symlink_to(target)
    settings = Settings(
        _env_file=None, authorized_catalog_path=str(link), authorized_media_hosts=[MEDIA_HOST]
    )
    assert await Catalog(settings).load() == []


def test_production_explicit_cors_and_generic_server_errors_no_secret_reflection():
    app = create_app(
        Settings(
            _env_file=None, environment="production", cors_origins=["https://beta.example.org"]
        )
    )

    @app.get("/api/test-only-failure")
    async def fail():
        raise ValueError("PRIVATE_RIGHTS_REFERENCE_NOT_FOR_CLIENT")

    with TestClient(app, raise_server_exceptions=False) as client:
        allowed = client.options(
            "/api/analyze",
            headers={"Origin": "https://beta.example.org", "Access-Control-Request-Method": "POST"},
        )
        assert allowed.headers["access-control-allow-origin"] == "https://beta.example.org"
        denied = client.options(
            "/api/analyze",
            headers={
                "Origin": "https://untrusted.example.org",
                "Access-Control-Request-Method": "POST",
            },
        )
        assert "access-control-allow-origin" not in denied.headers
        response = client.get("/api/test-only-failure")
        assert response.status_code == 500 and response.json()["error"]["code"] == "server_error"
        assert "PRIVATE_RIGHTS" not in response.text
