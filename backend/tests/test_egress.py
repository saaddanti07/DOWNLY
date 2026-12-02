import base64
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import httpx
import pytest

from app.config import Settings
from app.egress import GuardedProxy
from app.errors import ApiError
from app.middleware import LimitsMiddleware


def test_proxy_requires_authentication():
    with GuardedProxy(max_bytes=4096, timeout=3) as proxy:
        with httpx.Client(proxy=f"http://127.0.0.1:{proxy.port}", trust_env=False) as client:
            response = client.get("http://www.youtube.com/")
            assert response.status_code == 407


def test_redirect_to_private_ip_is_rejected_at_next_connection(monkeypatch):
    class Upstream(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(302)
            self.send_header("Location", "http://127.0.0.1/secrets")
            self.end_headers()

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Upstream)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    calls = []

    def controlled_connection(host, port, timeout):
        calls.append(host)
        assert host == "www.youtube.com"  # Private redirect must fail before connecting.
        return socket.create_connection(server.server_address, timeout=timeout)

    monkeypatch.setattr("app.egress.connect_public", controlled_connection)
    try:
        with GuardedProxy(max_bytes=4096, timeout=3) as proxy:
            with httpx.Client(proxy=proxy.url, trust_env=False, follow_redirects=True) as client:
                response = client.get("http://www.youtube.com/watch?v=fixture")
                assert response.status_code == 403
                assert proxy.blocked_code == "unsafe_url"
        assert calls == ["www.youtube.com"]
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=1)


def test_https_connect_refuses_private_dns_target(monkeypatch):
    def deny(*args):
        raise ApiError("unsafe_url", 422)

    monkeypatch.setattr("app.egress.connect_public", deny)
    with GuardedProxy(max_bytes=4096, timeout=3) as proxy:
        with httpx.Client(proxy=proxy.url, trust_env=False) as client:
            with pytest.raises(httpx.ProxyError):
                client.get("https://www.youtube.com/watch?v=fixture")
            assert proxy.blocked_code == "unsafe_url"


def test_proxy_byte_limit():
    proxy = GuardedProxy(max_bytes=10, timeout=1)
    proxy.consume(10)
    with pytest.raises(ApiError, match="file_too_large"):
        proxy.consume(1)


def test_connect_only_permits_tls_port():
    with GuardedProxy(max_bytes=4096, timeout=3) as proxy:
        auth = base64.b64encode(f"downly:{proxy.token}".encode()).decode()
        with socket.create_connection(("127.0.0.1", proxy.port)) as connection:
            connection.sendall(
                f"CONNECT youtube.com:22 HTTP/1.0\r\nProxy-Authorization: Basic {auth}\r\n\r\n".encode()
            )
            assert b"403" in connection.recv(4096)


def test_trusted_proxy_parsing_peels_rightmost_trusted_hops_only():
    middleware = LimitsMiddleware(
        None, Settings(_env_file=None, trusted_proxy_cidrs=["10.0.0.0/8"])
    )
    assert (
        middleware.client_ip(
            {"client": ("10.1.1.1", 123)}, {b"x-forwarded-for": b"8.8.8.8, 1.1.1.1"}
        )
        == "1.1.1.1"
    )
    assert (
        middleware.client_ip({"client": ("9.9.9.9", 123)}, {b"x-forwarded-for": b"8.8.8.8"})
        == "9.9.9.9"
    )


async def test_http_clients_reject_cookies_and_do_not_read_redirect_bodies():
    from app.http_client import open_public_stream, public_client

    class UnreadBody(httpx.AsyncByteStream):
        async def __aiter__(self):
            raise AssertionError("Redirect body must not be buffered")
            yield b""

    seen = []

    async def upstream(request):
        seen.append(request)
        assert "cookie" not in request.headers
        assert "authorization" not in request.headers
        if request.url.path == "/start":
            return httpx.Response(
                302,
                stream=UnreadBody(),
                headers={"Location": "/end", "Set-Cookie": "session=secret; Path=/"},
            )
        return httpx.Response(200, stream=httpx.ByteStream(b"bytes"))

    # Reuse the real client's cookie policy with a test-only network transport.
    configured = public_client("http://127.0.0.1:9", 2, "https://youtube.com/")
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(upstream), cookies=configured.cookies.jar
    ) as client:
        response = await open_public_stream(client, "GET", "https://public.example.org/start")
        assert await response.aread() == b"bytes"
        await response.aclose()
    await configured.aclose()
    assert len(seen) == 2


async def test_unbounded_redirect_chain_fails():
    from app.http_client import open_public_stream

    async def redirect(request):
        return httpx.Response(302, headers={"Location": "https://youtube.com/again"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(redirect)) as client:
        with pytest.raises(httpx.TooManyRedirects):
            await open_public_stream(client, "GET", "https://youtube.com/start")
