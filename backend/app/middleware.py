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
            for key in list(self.buckets):
                if not self.buckets[key] or self.buckets[key][-1] <= now - 60:
                    self.buckets.pop(key)
                else:
                    break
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

            async def replay():
                return {"type": "http.request", "body": bytes(chunks), "more_body": False}

            receive = replay

        async def safe_send(message):
            if message["type"] == "http.response.start":
                message["headers"] = list(message.get("headers", [])) + [
                    (b"cache-control", b"no-store"),
                    (b"x-content-type-options", b"nosniff"),
                    (b"referrer-policy", b"no-referrer"),
                ]
            await send(message)

        await self.app(scope, receive, safe_send)
