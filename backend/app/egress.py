"""Private per-operation forward proxy. All extractor/stream traffic passes here.

No TLS interception: CONNECT validates and pins the tunnel destination. Every new
connection (including redirects) revalidates DNS. Loopback listener is authenticated,
never exposed by the web app. Bounded lifetime, connections, bytes and socket time.
"""

import asyncio
import base64
import hmac
import re
import secrets
import select
import socket
import socketserver
import threading
import time
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlsplit

from .errors import ApiError
from .security import clean_url, connect_public


class ProxyServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    daemon_threads = True
    allow_reuse_address = False

    def verify_request(self, request, client_address):
        # Bound thread creation before dispatch, even for malformed local requests.
        if not self.guard.slots.acquire(blocking=False):
            return False
        if not self.guard.track(request):
            self.guard.untrack(request)
            self.guard.slots.release()
            return False
        return True

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.guard.untrack(request)
            self.guard.slots.release()

    def handle_error(self, request, client_address):
        pass  # Never print URLs, tokens or query strings.


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(self.server.guard.socket_timeout)

    def authorized(self):
        guard = self.server.guard
        expected = "Basic " + base64.b64encode(("downly:" + guard.token).encode()).decode()
        if not hmac.compare_digest(
            self.headers.get("Proxy-Authorization", "").encode("utf-8"), expected.encode()
        ):
            self.send_error(407)
            return False
        with guard.lock:
            guard.connections += 1
            allowed = guard.connections <= 80 and time.monotonic() < guard.deadline
        if not allowed:
            self.send_error(429)
        return allowed

    def do_CONNECT(self):
        if not self.authorized():
            return
        try:
            # Reject userinfo, paths, encoded hosts and ports other than TLS.
            if not re.fullmatch(r"[A-Za-z0-9.-]+:443", self.path):
                raise ApiError("unsafe_url")
            url = clean_url("https://" + self.path)
            host = urlsplit(url).hostname
            with self.server.guard.remote(host, 443) as remote:
                self.send_response(200, "Connection established")
                self.end_headers()
                self.relay(remote, tunnel=True)
        except ApiError as exc:
            self.server.guard.blocked_code = exc.code
            self.send_error(403)
        except (OSError, ValueError):
            pass

    def do_GET(self):
        self.forward()

    def do_HEAD(self):
        self.forward()

    def do_POST(self):
        self.forward()

    def forward(self):
        if not self.authorized():
            return
        try:
            url = clean_url(self.path)
            parts = urlsplit(url)
            if parts.scheme != "http" or self.headers.get("Transfer-Encoding"):
                raise ApiError("unsafe_url")
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 <= length <= 65536:
                raise ApiError("unsafe_url")
            with self.server.guard.remote(parts.hostname, 80) as remote:
                path = parts.path + ("?" + parts.query if parts.query else "")
                remote.sendall(
                    f"{self.command} {path} HTTP/1.0\r\nHost: {parts.hostname}\r\nConnection: close\r\n".encode()
                )
                forbidden = {
                    "host",
                    "connection",
                    "proxy-authorization",
                    "proxy-connection",
                    "cookie",
                    "authorization",
                    "transfer-encoding",
                    "upgrade",
                    "keep-alive",
                    "te",
                    "trailer",
                }
                for key, value in self.headers.items():
                    if key.lower() not in forbidden:
                        remote.sendall(f"{key}: {value}\r\n".encode("latin-1"))
                remote.sendall(b"\r\n")
                if length:
                    body = self.rfile.read(length)
                    self.server.guard.consume(len(body))
                    remote.sendall(body)
                self.relay(remote, tunnel=False)
        except ApiError as exc:
            self.server.guard.blocked_code = exc.code
            self.send_error(403)
        except (OSError, ValueError):
            pass

    def relay(self, remote, *, tunnel):
        guard = self.server.guard
        while time.monotonic() < guard.deadline and not guard.closed:
            readers = [remote, self.connection] if tunnel else [remote]
            ready, _, _ = select.select(
                readers, [], [], min(1, max(0, guard.deadline - time.monotonic()))
            )
            if not ready:
                continue
            for source in ready:
                data = source.recv(65536)
                if not data:
                    return
                guard.consume(len(data))
                target = self.connection if source is remote else remote
                target.sendall(data)


class GuardedProxy:
    def __init__(self, *, max_bytes: int, timeout: float, socket_timeout: float = 10):
        self.remaining = max_bytes
        self.deadline = time.monotonic() + timeout
        self.socket_timeout = socket_timeout
        self.token = secrets.token_urlsafe(24)
        self.lock = threading.Lock()
        self.slots = threading.BoundedSemaphore(8)
        self.connections = 0
        self.closed = False
        self.blocked_code = None
        self.sockets: set[socket.socket] = set()

    def track(self, sock):
        with self.lock:
            if self.closed or time.monotonic() >= self.deadline:
                sock.close()
                return False
            self.sockets.add(sock)
            return True

    def untrack(self, sock):
        with self.lock:
            self.sockets.discard(sock)

    @contextmanager
    def remote(self, host, port):
        remaining = min(self.socket_timeout, self.deadline - time.monotonic())
        if remaining <= 0:
            raise ApiError("processing_timeout")
        remote = connect_public(host, port, remaining)
        if not self.track(remote):
            raise ApiError("processing_timeout")
        try:
            yield remote
        finally:
            self.untrack(remote)
            remote.close()

    def consume(self, length):
        with self.lock:
            self.remaining -= length
            if self.remaining < 0:
                self.blocked_code = "file_too_large"
                raise ApiError("file_too_large", 413)

    def __enter__(self):
        self.server = ProxyServer(("127.0.0.1", 0), Handler)
        self.server.guard = self
        self.port = self.server.server_address[1]
        self.url = f"http://downly:{self.token}@127.0.0.1:{self.port}"
        self.thread = threading.Thread(
            target=self.server.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True
        )
        self.thread.start()
        return self

    def __exit__(self, *args):
        with self.lock:
            self.closed = True
            sockets = list(self.sockets)
            self.sockets.clear()
        for sock in sockets:
            try:
                sock.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            sock.close()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=1)

    async def __aenter__(self):
        # Creation is synchronous/short; no await between acquiring the listener
        # and entering the async context (cancellation cannot strand it).
        return self.__enter__()

    async def __aexit__(self, *args):
        import anyio

        with anyio.CancelScope(shield=True):
            await asyncio.to_thread(self.__exit__, *args)
