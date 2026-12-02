import asyncio
import threading
import time

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.errors import ApiError
from app.extractor import eligible_formats, extract
from app.jobs import Jobs
from app.main import create_app
from app.resolver import PublicResolver
from app.security import clean_url, public_ip


async def test_expired_cancelling_job_retains_slot_until_cleanup(monkeypatch):
    started = asyncio.Event()
    cleaning = asyncio.Event()
    finish = asyncio.Event()

    async def slow(*args):
        started.set()
        try:
            await asyncio.sleep(60)
        finally:
            cleaning.set()
            await finish.wait()

    monkeypatch.setattr("app.jobs.analyze", slow)
    jobs = Jobs(Settings(_env_file=None, max_concurrent_analyses=1))
    job = jobs.create("https://youtube.com/watch?v=Abcdef_12-3", "youtube")
    await started.wait()
    job.expires = time.monotonic() - 1
    jobs.purge()
    await cleaning.wait()
    with pytest.raises(ApiError, match="server_busy"):
        jobs.create("https://youtube.com/watch?v=Abcdef_12-3", "youtube")
    close = asyncio.create_task(jobs.close())
    await asyncio.sleep(0)
    assert not close.done()
    finish.set()
    await close
    assert job.task.done() and job.task.cancelled()
    assert not jobs.tasks and not jobs.items


async def test_cancellation_during_spawn_still_kills_and_reaps(monkeypatch):
    started = asyncio.Event()
    finish = asyncio.Event()

    class Process:
        returncode = None
        killed = False
        reaped = False

        def kill(self):
            self.killed = True
            self.returncode = -9

        async def wait(self):
            self.reaped = True

    process = Process()

    async def spawn(*args, **kwargs):
        started.set()
        await finish.wait()
        return process

    monkeypatch.setattr("app.extractor.asyncio.create_subprocess_exec", spawn)
    task = asyncio.create_task(
        extract("https://youtube.com/watch?v=Abcdef_12-3", Settings(_env_file=None))
    )
    await started.wait()
    task.cancel()
    await asyncio.sleep(0)
    finish.set()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert process.killed and process.reaped


async def test_native_dns_timeouts_do_not_release_running_work_slots(monkeypatch):
    finish = threading.Event()

    def lookup(url):
        finish.wait(2)
        return url

    monkeypatch.setattr("app.resolver.check_public_url", lookup)
    resolver = PublicResolver()
    try:
        outcomes = await asyncio.gather(
            *[resolver.check("https://youtube.com/", 0.02) for _ in range(4)],
            return_exceptions=True,
        )
        assert all(isinstance(error, ApiError) for error in outcomes)
        with pytest.raises(ApiError, match="server_busy"):
            await resolver.check("https://youtube.com/", 0.02)
    finally:
        finish.set()
        resolver.close()
        await asyncio.sleep(0.05)


@pytest.mark.parametrize("value", [float("nan"), float("inf"), 10**400, True, "10", None])
async def test_nonfinite_and_untyped_metadata_is_not_a_result(value):
    with pytest.raises(ApiError):
        await eligible_formats({"duration": value, "formats": []}, Settings(_env_file=None))


@pytest.mark.parametrize("formats", [None, {}, "bad", [None, 42, "bad"]])
async def test_unexpected_format_shapes_fail_safely(formats):
    with pytest.raises(ApiError):
        await eligible_formats({"duration": 1, "formats": formats}, Settings(_env_file=None))


@pytest.mark.parametrize(
    "ip", ["64:ff9b::7f00:1", "64:ff9b:1::a00:1", "192.0.0.8", "192.88.99.1", "2001:1::1"]
)
def test_special_and_nat64_ranges_are_not_public(ip):
    assert not public_ip(ip)


def test_unicode_paths_are_ascii_normalized_without_changing_identity():
    assert (
        clean_url("https://youtube.com/مرحبا?q=سلام#x")
        == "https://youtube.com/%D9%85%D8%B1%D8%AD%D8%A8%D8%A7?q=%D8%B3%D9%84%D8%A7%D9%85"
    )
    with pytest.raises(ApiError):
        clean_url("https://youtube.com/%invalid")


@pytest.mark.parametrize(
    "origin",
    [
        "*",
        "null",
        "https://example.com/",
        "https://user:secret@example.com",
        "https://example.com?q=x",
    ],
)
def test_cors_config_does_not_allow_wildcards_credentials_or_paths(origin):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, cors_origins=[origin])


@pytest.mark.parametrize(
    "code,status",
    [
        ("restricted_content", 403),
        ("processing_timeout", 504),
        ("temporary_error", 503),
        ("no_formats", 422),
        ("file_too_large", 413),
    ],
)
def test_download_options_preserves_failure_status(client, public_dns, monkeypatch, code, status):
    from test_api import wait_for_job

    async def fail(*args):
        raise ApiError(code)

    monkeypatch.setattr("app.jobs.analyze", fail)
    job_id = client.post(
        "/api/analyze", json={"url": "https://youtube.com/watch?v=Abcdef_12-3", "authorized": True}
    ).json()["jobId"]
    wait_for_job(client, job_id)
    response = client.get("/api/download-options", params={"job_id": job_id})
    assert response.status_code == status and response.json()["error"]["code"] == code


def test_security_headers_cover_early_errors_cors_and_static_responses():
    app = create_app(Settings(_env_file=None, environment="production", serve_frontend=False))
    with TestClient(app) as client:
        for response in [
            client.get("/api/health"),
            client.post("/api/analyze", content="bad"),
            client.get("/no-such-route"),
            client.get("/api/docs"),
            client.options(
                "/api/analyze",
                headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
            ),
        ]:
            assert response.headers["x-content-type-options"] == "nosniff"
            assert response.headers["referrer-policy"] == "no-referrer"
            assert response.headers["x-frame-options"] == "DENY"
            assert "frame-ancestors" in response.headers["content-security-policy"]
        response = client.post("/api/health", json={})
        assert (
            response.status_code == 405 and response.json()["error"]["code"] == "method_not_allowed"
        )


def test_process_wide_native_dns_admission(monkeypatch):
    from unittest.mock import Mock

    from app.security import resolve_public

    slot = threading.BoundedSemaphore(1)
    slot.acquire()
    dns = Mock()
    monkeypatch.setattr("app.security.DNS_SLOTS", slot)
    monkeypatch.setattr("app.security.socket.getaddrinfo", dns)
    try:
        with pytest.raises(ApiError, match="server_busy"):
            resolve_public("youtube.com", 443)
        dns.assert_not_called()
    finally:
        slot.release()


async def test_global_api_capacity_is_bounded_but_health_remains_available():
    from app.middleware import LimitsMiddleware

    entered = asyncio.Event()
    finish = asyncio.Event()

    async def downstream(scope, receive, send):
        if scope["path"] != "/api/health":
            entered.set()
            await finish.wait()
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    middleware = LimitsMiddleware(downstream, Settings(_env_file=None, max_concurrent_requests=1))

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    messages = []

    async def send(message):
        messages.append(message)

    scope = {
        "type": "http",
        "path": "/api/jobs/" + "a" * 43,
        "method": "GET",
        "headers": [],
        "client": ("8.8.8.8", 1),
    }
    first = asyncio.create_task(middleware(scope, receive, send))
    await entered.wait()
    try:
        await middleware(scope, receive, send)
        assert messages[0]["status"] == 503
        await middleware({**scope, "path": "/api/health"}, receive, send)
        assert messages[-2]["status"] == 200
    finally:
        finish.set()
        await first
    assert middleware.active == 0


async def test_body_replay_once_then_actual_disconnect():
    from app.middleware import LimitsMiddleware

    received = []

    async def downstream(scope, receive, send):
        received.append(await receive())
        received.append(await receive())

    events = iter(
        [{"type": "http.request", "body": b"{}", "more_body": False}, {"type": "http.disconnect"}]
    )

    async def receive():
        return next(events)

    async def send(message):
        pass

    middleware = LimitsMiddleware(downstream, Settings(_env_file=None))
    await middleware(
        {
            "type": "http",
            "path": "/api/analyze",
            "method": "POST",
            "headers": [(b"content-type", b"application/json")],
        },
        receive,
        send,
    )
    assert received[0]["body"] == b"{}" and received[1]["type"] == "http.disconnect"


def test_proxy_closes_owned_sockets_without_waiting_for_socket_timeout():
    import socket

    from app.egress import GuardedProxy

    left, right = socket.socketpair()
    try:
        with GuardedProxy(max_bytes=4096, timeout=10) as proxy:
            assert proxy.track(left)
        assert left.fileno() == -1
        assert not proxy.sockets
        assert right.recv(1) == b""
    finally:
        left.close()
        right.close()
