import copy
import json
import subprocess
import sys
from pathlib import Path

import pytest

from app.config import Settings
from app.errors import ApiError
from app.extractor import eligible_formats, extract

BASE = {
    "duration": 10,
    "availability": "public",
    "formats": [
        {
            "url": "https://cdn.example.org/a.mp4",
            "ext": "mp4",
            "protocol": "https",
            "vcodec": "h264",
            "acodec": "aac",
            "filesize": 1024,
            "height": 720,
        }
    ],
}
SETTINGS = Settings(_env_file=None)


@pytest.mark.parametrize(
    "change",
    [
        {"availability": "private"},
        {"availability": "needs_auth"},
        {"availability": "premium_only"},
        {"has_drm": True},
        {"age_limit": 18},
        {"is_live": True},
        {"live_status": "is_upcoming"},
    ],
)
async def test_restricted_metadata_cannot_produce_formats(change):
    with pytest.raises(ApiError, match="restricted_content"):
        await eligible_formats({**BASE, **change}, SETTINGS)


@pytest.mark.parametrize(
    "change",
    [
        {"has_drm": True},
        {"protocol": "m3u8_native"},
        {"protocol": "http_dash_segments"},
        {"acodec": "none"},
        {"vcodec": "none"},
        {"fragments": [{"url": "x"}]},
        {"filesize": 2**31},
        {"ext": "m3u8"},
        {"url": "http://127.0.0.1/media.mp4"},
    ],
)
async def test_ineligible_formats_excluded(change, public_dns):
    info = copy.deepcopy(BASE)
    info["formats"][0].update(change)
    with pytest.raises(ApiError, match="no_formats"):
        await eligible_formats(info, SETTINGS)


async def test_real_metadata_preserved_and_deduplicated(public_dns):
    info = copy.deepcopy(BASE)
    info["formats"] *= 2
    formats = await eligible_formats(info, SETTINGS)
    assert len(formats) == 1
    assert formats[0]["quality"] == "720p"
    assert formats[0]["sizeBytes"] == 1024
    assert formats[0]["upstream_url"] == BASE["formats"][0]["url"]


async def test_duration_limit_enforced():
    with pytest.raises(ApiError, match="file_too_large"):
        await eligible_formats({**BASE, "duration": SETTINGS.max_duration_seconds + 1}, SETTINGS)


def test_actual_isolated_worker_rejects_unsupported_source_without_success():
    # Executes installed yt-dlp, not a mock. This URL has no allowed extractor.
    worker = Path(__file__).parents[1] / "app" / "extract_worker.py"
    payload = {
        "url": "https://example.org/not-a-supported-platform",
        "proxy_url": "http://downly:unused@127.0.0.1:9",
        "proxy_port": 9,
        "socket_timeout": 2,
    }
    response = subprocess.run(
        [sys.executable, "-I", str(worker)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        timeout=20,
    )
    assert response.returncode == 0, response.stderr
    result = json.loads(response.stdout)
    assert result["error"] == "processing_failed"
    assert "formats" not in result


async def test_parent_extract_reports_worker_failure_not_success():
    with pytest.raises(ApiError, match="processing_failed"):
        await extract("https://example.org/not-a-supported-platform", SETTINGS)


async def test_missing_size_uses_real_head_contract(public_dns, monkeypatch):
    import httpx

    info = copy.deepcopy(BASE)
    info["formats"][0].pop("filesize")
    methods = []

    async def head(request):
        methods.append(request.method)
        return httpx.Response(200, headers={"content-length": "2048"})

    monkeypatch.setattr(
        "app.extractor.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(head)),
    )
    formats = await eligible_formats(info, SETTINGS)
    assert methods == ["HEAD"]
    assert formats[0]["sizeBytes"] == 2048


async def test_unknown_size_is_not_invented(public_dns, monkeypatch):
    import httpx

    info = copy.deepcopy(BASE)
    info["formats"][0].pop("filesize")

    async def head(request):
        return httpx.Response(200)

    monkeypatch.setattr(
        "app.extractor.public_client",
        lambda *args: httpx.AsyncClient(transport=httpx.MockTransport(head)),
    )
    with pytest.raises(ApiError, match="no_formats"):
        await eligible_formats(info, SETTINGS)
