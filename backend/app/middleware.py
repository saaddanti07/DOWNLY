"""Pure ASGI limits apply before JSON parsing. Never trust arbitrary forwarded IPs."""

import asyncio
import ipaddress
import time
from collections import OrderedDict, deque

from starlette.responses import JSONResponse

from .errors import ApiError


class LimitsMiddleware:
    def __init__(self, app, settings):
        self.app = app
        self.settings = settings
        self.buckets = OrderedDict()
        self.max_clients = 10000
        self.active = 0
        self.trusted_proxies = [
            ipaddress.ip_network(value) for value in settings.trusted_proxy_cidrs
        ]

    def client_ip(self, scope, headers):
        peer = (scope.get("client") or ("unknown",))[0]
        try:
            address = ipaddress.ip_address(peer)
            if not any(address in network for network in self.trusted_proxies):
                return peer
            forwarded = headers.get(b"x-forwarded-for", b"").decode("ascii").split(",")
            if not 1 <= len(forwarded) <= 20:
                return peer
            # Peel ONLY configured trusted hops from the right. Client-supplied
            # leftmost values cannot override the first untrusted hop.
            for value in reversed(forwarded):
                address = ipaddress.ip_address(value.strip())
                if not any(address in network for network in self.trusted_proxies):
                    return str(address)
            return str(address)
        except (ValueError, UnicodeError):
            return peer

    async def __call__(self, scope, receive, send):
        bounded = (
            scope["type"] == "http"
            and scope["path"].startswith("/api/")
            and not (scope["path"] == "/api/health" and scope["method"] == "GET")
        )
        if not bounded:
            return await self.dispatch(scope, receive, send)
        if self.active >= self.settings.max_concurrent_requests:
            return await JSONResponse(
                {"error": ApiError("server_busy").payload()},
                status_code=503,
                headers={"Retry-After": "10"},
            )(scope, receive, send)
        self.active += 1
        try:
            return await self.dispatch(scope, receive, send)
        finally:
            self.active -= 1

    async def dispatch(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path = scope["path"]
        if not path.startswith("/api/"):
            return await self.app(scope, receive, send)
        headers = dict(scope.get("headers", []))

        async def fail(code, status):
            extra = {"Retry-After": "60"} if status in (429, 503) else {}
            await JSONResponse(
                {"error": ApiError(code, status).payload()}, status_code=status, headers=extra
            )(scope, receive, send)

        if path != "/api/health" and scope["method"] != "OPTIONS":
            client = self.client_ip(scope, headers)
            kind = (
                "analyze"
                if path == "/api/analyze"
                else "download"
                if path.startswith("/api/download/")
                else "general"
            )
            limit = {
                "analyze": self.settings.rate_analyses_per_minute,
                "download": self.settings.rate_downloads_per_minute,
                "general": self.settings.rate_requests_per_minute,
            }[kind]
            now = time.monotonic()
            # Fail closed when full rather than evicting active clients (which resets limits).
            while self.buckets:
                oldest = next(iter(self.buckets.values()))
                if oldest and oldest[-1] > now - 60:
                    break
                self.buckets.popitem(last=False)
            key = (client, kind)
            if key not in self.buckets and len(self.buckets) >= self.max_clients:
                return await fail("server_busy", 503)
            bucket = self.buckets.setdefault(key, deque())
            while bucket and bucket[0] <= now - 60:
                bucket.popleft()
            if len(bucket) >= limit:
                return await fail("rate_limited", 429)
            bucket.append(now)
            self.buckets.move_to_end(key)
        if scope["method"] in ("POST", "PUT", "PATCH"):
            try:
                length = int(headers.get(b"content-length", b"0"))
                if length < 0 or length > 8192:
                    return await fail("invalid_request", 413)
            except ValueError:
                return await fail("invalid_request", 400)
            if (
                headers.get(b"content-type", b"").split(b";")[0].strip().lower()
                != b"application/json"
            ):
                return await fail("invalid_request", 415)
            chunks = bytearray()
            try:
                async with asyncio.timeout(self.settings.socket_timeout_seconds):
                    while True:
                        message = await receive()
                        if message["type"] == "http.disconnect":
                            return
                        chunks.extend(message.get("body", b""))
                        if len(chunks) > 8192:
                            return await fail("invalid_request", 413)
                        if not message.get("more_body"):
                            break
            except TimeoutError:
                return await fail("processing_timeout", 408)

            original_receive = receive
            body = bytes(chunks)
            replayed = False

            async def replay():
                nonlocal replayed
                if replayed:
                    return await original_receive()
                replayed = True
                return {"type": "http.request", "body": body, "more_body": False}

            receive = replay

        await self.app(scope, receive, send)


def security_headers(production: bool, api: bool) -> dict[str, str]:
    headers = {
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    }
    if api:
        headers["Cache-Control"] = "no-store"
    if production:
        headers.update(
            {
                "Strict-Transport-Security": "max-age=31536000",
                "X-Frame-Options": "DENY",
                "Content-Security-Policy": "base-uri 'none'; object-src 'none'; frame-ancestors 'none'",
            }
        )
    return headers


class SecurityHeadersMiddleware:
    def __init__(self, app, production: bool):
        self.app = app
        self.production = production

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        additions = security_headers(self.production, scope["path"].startswith("/api/"))

        async def safe_send(message):
            if message["type"] == "http.response.start":
                keys = {key.lower().encode() for key in additions}
                message["headers"] = [
                    (key, value)
                    for key, value in message.get("headers", [])
                    if key.lower() not in keys
                ] + [(key.lower().encode(), value.encode()) for key, value in additions.items()]
            await send(message)

        await self.app(scope, receive, safe_send)
