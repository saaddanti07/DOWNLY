"""Authorized integration contracts; all upstream content in this suite is a fixture."""

import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.errors import ApiError
from app.integrations import ADAPTERS, analyze, reauthorize, recognize
from app.integrations.catalog import Catalog
from app.main import create_app

YOUTUBE = "https://www.youtube.com/watch?v=Abcdef_12-3"
URLS = {
    "youtube": YOUTUBE,
    "tiktok": "https://www.tiktok.com/@creator/video/1234567890",
    "instagram": "https://www.instagram.com/reel/AbCd_12/",
    "facebook": "https://www.facebook.com/watch/?v=1234567890",
}


@pytest.mark.parametrize(
    "url,platform,content_id",
    [
        (YOUTUBE, "youtube", "Abcdef_12-3"),
        ("https://youtu.be/Abcdef_12-3?t=10", "youtube", "Abcdef_12-3"),
        ("https://m.youtube.com/shorts/Abcdef_12-3", "youtube", "Abcdef_12-3"),
        ("https://youtube.com/live/Abcdef_12-3", "youtube", "Abcdef_12-3"),
        ("https://youtube-nocookie.com/embed/Abcdef_12-3", "youtube", "Abcdef_12-3"),
        (URLS["tiktok"], "tiktok", "1234567890"),
        ("https://vm.tiktok.com/ZABC12/", "tiktok", None),
        ("https://vt.tiktok.com/ZABC12/", "tiktok", None),
        ("https://www.tiktok.com/t/ZABC12/", "tiktok", None),
        (URLS["instagram"], "instagram", "post:AbCd_12"),
        ("https://instagr.am/p/AbCd_12/", "instagram", "post:AbCd_12"),
        ("https://instagram.com/stories/creator/123456", "instagram", "story:123456"),
        (URLS["facebook"], "facebook", "1234567890"),
        ("https://fb.com/creator/videos/1234567890", "facebook", "1234567890"),
        ("https://m.facebook.com/video.php?v=1234567890", "facebook", "1234567890"),
        ("https://facebook.com/reel/1234567890", "facebook", "1234567890"),
        ("https://fb.watch/AbCd12/", "facebook", None),
        ("https://facebook.com/share/v/AbCd12/", "facebook", None),
    ],
)
def test_independent_adapters_recognize_only_content_shapes(url, platform, content_id):
    adapter, ref = recognize(url)
    assert adapter.platform == platform
    assert ref.content_id == content_id


@pytest.mark.parametrize(
    "url",
    [
        "https://youtube.com/",
        "https://youtube.com/@creator",
        "https://youtube.com/results?v=Abcdef_12-3",
        "https://youtube.com/watch?v=Abcdef_12-3&v=other",
        "https://youtu.be/short",
        "https://youtube-nocookie.com/watch?v=Abcdef_12-3",
        "https://evil.youtube.com/watch?v=Abcdef_12-3",
        "https://tiktok.com/@creator",
        "https://tiktok.com/@creator/photo/123",
        "https://tiktok.com/anything/123",
        "https://vm.tiktok.com/a/b",
        "https://instagram.com/creator/",
        "https://instagram.com/explore/tags/videos",
        "https://instagram.com/direct/inbox",
        "https://facebook.com/creator",
        "https://facebook.com/watch/?v=abc",
        "https://facebook.com/watch/?v=1&v=2",
        "https://facebook.com/login",
        "https://fb.watch/abc/def",
        "https://youtube.com.evil.org/watch?v=Abcdef_12-3",
        "https://127.0.0.1/watch?v=Abcdef_12-3",
        "https://user:secret@youtube.com/watch?v=Abcdef_12-3",
    ],
)
def test_malformed_profile_search_and_spoofed_links_are_rejected(url):
    with pytest.raises(ApiError):
        recognize(url)


@pytest.mark.parametrize("platform", URLS)
async def test_no_integration_never_calls_legacy_extractor(monkeypatch, platform):
    def forbidden(*args, **kwargs):
        pytest.fail("Platform scraping/worker fallback must never run")

    monkeypatch.setattr("app.extractor.extract", forbidden)
    monkeypatch.setattr("asyncio.create_subprocess_exec", forbidden)
    with pytest.raises(ApiError) as error:
        await analyze(URLS[platform], Settings(_env_file=None))
    assert error.value.code == "integration_unavailable"
    assert error.value.status == 503
    assert error.value.payload()["officialAlternativeUrl"] == ADAPTERS[platform].official_url


@pytest.mark.parametrize(
    "url", ["https://vm.tiktok.com/abc", "https://fb.watch/abc", "https://facebook.com/share/v/abc"]
)
async def test_short_links_require_official_resolution_not_redirect_scraping(url):
    with pytest.raises(ApiError) as error:
        await analyze(url, Settings(_env_file=None))
    assert error.value.code == "operation_not_supported"


@pytest.fixture
def catalog_setup(tmp_path):
    path = tmp_path / "grants.json"
    settings = Settings(
        _env_file=None,
        authorized_catalog_path=str(path),
        authorized_media_hosts=["originals.example.org"],
    )
    grant = {
        "platform": "youtube",
        "source_url": YOUTUBE,
        "media_url": "https://originals.example.org/original.mp4?signature=private",
        "title": "Fixture creator original",
        "duration_seconds": 12.5,
        "container": "mp4",
        "muxed_audio_video": True,
        "download_permitted": True,
        "audience": "public",
        "rights_basis": "creator_original",
        "rights_reference": "Private verified agreement fixture",
        "expires_at": int(time.time()) + 600,
    }
    path.write_text(json.dumps([grant]))
    return settings, path, grant


@pytest.fixture
def head_transport(monkeypatch):
    requests = []

    async def upstream(request):
        requests.append(request)
        assert request.method == "HEAD"
        assert "cookie" not in request.headers and "authorization" not in request.headers
        return httpx.Response(200, headers={"Content-Type": "video/mp4", "Content-Length": "1024"})

    monkeypatch.setattr(
        "app.integrations.catalog.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(upstream)),
    )
    return requests


@pytest.mark.parametrize("platform", URLS)
async def test_authorized_original_returns_only_reviewed_metadata_and_real_head_size(
    catalog_setup, head_transport, platform
):
    settings, path, grant = catalog_setup
    grant.update(platform=platform, source_url=URLS[platform])
    path.write_text(json.dumps([grant]))
    info = await analyze(URLS[platform], settings)
    assert info["title"] == grant["title"] and info["duration"] == 12.5
    assert info["formats"][0]["filesize"] == 1024
    assert len(head_transport) == 1
    assert "rights_reference" not in str(info)


@pytest.mark.parametrize(
    "change,code",
    [
        ({"download_permitted": False}, "integration_unavailable"),
        ({"download_permitted": 1}, "integration_unavailable"),
        ({"muxed_audio_video": False}, "integration_unavailable"),
        ({"audience": "private"}, "integration_unavailable"),
        ({"expires_at": 1}, "authorization_expired"),
        ({"source_url": "https://youtu.be/Zbcdef_12-3"}, "permission_required"),
        ({"media_url": "https://evil.example.org/original.mp4"}, "permission_required"),
        ({"media_url": "http://originals.example.org/original.mp4"}, "permission_required"),
        ({"rights_reference": " "}, "integration_unavailable"),
        ({"duration_seconds": float("nan")}, "integration_unavailable"),
        ({"duration_seconds": 1900.0}, "file_too_large"),
    ],
)
async def test_missing_expired_or_invalid_grants_never_probe_media(
    catalog_setup, monkeypatch, change, code
):
    settings, path, grant = catalog_setup
    grant.update(change)
    path.write_text(json.dumps([grant]))

    def forbidden(*args):
        pytest.fail("Denied grants must not contact media")

    monkeypatch.setattr("app.integrations.catalog.public_client", forbidden)
    with pytest.raises(ApiError) as error:
        await analyze(YOUTUBE, settings)
    assert error.value.code == code


async def test_catalog_change_revokes_existing_transfer_permission(catalog_setup):
    settings, path, grant = catalog_setup
    await reauthorize(YOUTUBE, grant["media_url"], settings)
    path.write_text("[]")
    with pytest.raises(ApiError, match="permission_required"):
        await reauthorize(YOUTUBE, grant["media_url"], settings)


async def test_catalog_duplicate_and_oversize_fail_closed(catalog_setup):
    settings, path, grant = catalog_setup
    path.write_text(json.dumps([grant, grant]))
    with pytest.raises(ApiError, match="integration_unavailable"):
        await analyze(YOUTUBE, settings)
    path.write_text('[{"platform":"youtube","platform":"facebook"}]')
    with pytest.raises(ApiError, match="integration_unavailable"):
        await Catalog(settings).load()
    path.write_bytes(b" " * (1024 * 1024 + 1))
    with pytest.raises(ApiError, match="integration_unavailable"):
        await Catalog(settings).load()


@pytest.mark.parametrize(
    "status,headers,code",
    [
        (403, {}, "restricted_content"),
        (404, {}, "source_expired"),
        (503, {}, "temporary_error"),
        (200, {"Content-Type": "text/html"}, "source_expired"),
        (200, {"Content-Length": "0"}, "source_expired"),
        (200, {"Content-Length": str(2**30)}, "file_too_large"),
        (302, {"Location": "https://youtube.com/watch?v=Abcdef_12-3"}, "permission_required"),
        (302, {"Location": "http://originals.example.org/original.mp4"}, "permission_required"),
    ],
)
async def test_inaccessible_or_redirected_originals_fail_honestly(
    catalog_setup, monkeypatch, status, headers, code
):
    settings, _, _ = catalog_setup
    requests = []

    async def upstream(request):
        requests.append(request)
        return httpx.Response(
            status, headers={"Content-Type": "video/mp4", "Content-Length": "1024", **headers}
        )

    monkeypatch.setattr(
        "app.integrations.catalog.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(upstream)),
    )
    with pytest.raises(ApiError) as error:
        await analyze(YOUTUBE, settings)
    assert error.value.code == code
    assert len(requests) == 1


def wait(client, job_id):
    for _ in range(100):
        result = client.get(f"/api/jobs/{job_id}").json()
        if result["status"] in ("failed", "succeeded"):
            return result
        time.sleep(0.01)
    pytest.fail("Job did not settle")


def test_public_api_capabilities_do_not_claim_download_permission(client):
    response = client.get("/api/platforms")
    assert response.status_code == 200
    assert {item["platform"] for item in response.json()["platforms"]} == set(URLS)
    for item in response.json()["platforms"]:
        assert not item["publicPlatformDownload"] and not item["officialApiConfigured"]
        assert item["authorizedOriginalDownload"] == "unavailable"
    item = client.post("/api/platform-capabilities", json={"url": "https://fb.watch/abc"}).json()
    assert item["requiresOfficialResolution"] and not item["downloadPermitted"]
    assert item["permissionStatus"] == "not_checked"


def test_real_default_job_fails_without_fabricated_metadata(client, public_dns):
    job_id = client.post("/api/analyze", json={"url": YOUTUBE, "authorized": True}).json()["jobId"]
    result = wait(client, job_id)
    assert result["status"] == "failed" and result["result"] is None
    assert result["error"]["code"] == "integration_unavailable"
    assert result["error"]["platform"] == "youtube"
    options = client.get("/api/download-options", params={"job_id": job_id})
    assert options.status_code == 503
    assert options.json()["error"]["officialAlternativeUrl"] == ADAPTERS["youtube"].official_url


def test_authorized_original_end_to_end_and_revocation(
    catalog_setup, head_transport, public_dns, monkeypatch
):
    settings, path, grant = catalog_setup
    app = create_app(settings)

    async def upstream(request):
        assert request.method == "GET"
        return httpx.Response(
            200,
            stream=httpx.ByteStream(b"fixture only"),
            headers={"Content-Type": "video/mp4", "Content-Length": "12"},
        )

    monkeypatch.setattr(
        "app.main.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(upstream)),
    )
    with TestClient(app) as client:
        job_id = client.post("/api/analyze", json={"url": YOUTUBE, "authorized": True}).json()[
            "jobId"
        ]
        result = wait(client, job_id)
        assert result["status"] == "succeeded"
        options = client.get("/api/download-options", params={"job_id": job_id})
        assert (
            "private" not in options.text
            and "rights" not in options.text
            and "originals.example" not in options.text
        )
        url = options.json()["formats"][0]["url"]
        assert client.get(url).content == b"fixture only"
        path.write_text("[]")
        denied = client.get(url)
        assert denied.status_code == 403 and denied.json()["error"]["code"] == "permission_required"
        assert app.state.jobs.downloads == 0


async def test_platform_host_cannot_be_used_as_original_even_if_allowlisted(catalog_setup):
    settings, path, grant = catalog_setup
    settings.authorized_media_hosts = ["youtube.com"]
    grant["media_url"] = YOUTUBE.replace("www.", "")
    path.write_text(json.dumps([grant]))
    with pytest.raises(ApiError, match="permission_required"):
        await analyze(YOUTUBE, settings)


async def test_even_allowlisted_platform_redirect_is_rejected(catalog_setup, monkeypatch):
    settings, _, _ = catalog_setup
    settings.authorized_media_hosts.append("youtube.com")
    called = []

    async def upstream(request):
        called.append(request.url.host)
        return httpx.Response(302, headers={"Location": "https://youtube.com/watch?v=Abcdef_12-3"})

    monkeypatch.setattr(
        "app.integrations.catalog.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(upstream)),
    )
    with pytest.raises(ApiError, match="permission_required"):
        await analyze(YOUTUBE, settings)
    assert called == ["originals.example.org"]


def test_analyze_rejects_unsupported_shapes_before_job_creation(client):
    response = client.post(
        "/api/analyze", json={"url": "https://youtube.com/@creator", "authorized": True}
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "unsupported_url"
    assert response.json()["error"]["officialAlternativeUrl"] == ADAPTERS["youtube"].official_url
    assert not client.app.state.jobs.items


async def test_download_cannot_switch_to_an_unapproved_original(catalog_setup):
    settings, _, _ = catalog_setup
    with pytest.raises(ApiError, match="permission_required"):
        await reauthorize(YOUTUBE, "https://originals.example.org/different.mp4", settings)


def test_download_rechecks_job_expiry_after_async_authorization(client, monkeypatch):
    from app.jobs import Job

    job = Job(
        "z" * 43,
        YOUTUBE,
        "youtube",
        time.monotonic() + 60,
        status="succeeded",
        formats=[
            {
                "id": "0",
                "container": "mp4",
                "quality": None,
                "sizeBytes": 3,
                "label": "Fixture",
                "upstream_url": "https://originals.example.org/original.mp4",
            }
        ],
    )
    client.app.state.jobs.items[job.id] = job

    async def expire(*args):
        job.expires = time.monotonic() - 1
        return ["originals.example.org"]

    monkeypatch.setattr("app.main.reauthorize", expire)
    response = client.get(f"/api/download/{job.id}/0")
    assert response.status_code == 404 and response.json()["error"]["code"] == "job_not_found"
    assert client.app.state.jobs.downloads == 0


async def test_original_client_does_not_disclose_source_or_signed_referer():
    from app.http_client import public_client

    async with public_client("http://127.0.0.1:9999", 10, None) as client:
        request = client.build_request(
            "HEAD", "https://originals.example.org/file?signature=private"
        )
        assert "referer" not in request.headers
        assert "cookie" not in request.headers
        assert "authorization" not in request.headers
