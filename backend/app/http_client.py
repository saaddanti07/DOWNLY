from http.cookiejar import CookieJar, DefaultCookiePolicy
from urllib.parse import urlsplit

import httpx

from .errors import ApiError
from .security import DOMAINS, clean_url


class RejectCookies(DefaultCookiePolicy):
    def set_ok(self, cookie, request):
        return False

    def return_ok(self, cookie, request):
        return False


def public_client(
    proxy_url: str, timeout: float, referer: str | None, user_agent: str = "DOWNLY/0.2"
) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        proxy=proxy_url,
        trust_env=False,
        timeout=timeout,
        follow_redirects=False,
        max_redirects=5,
        cookies=CookieJar(policy=RejectCookies()),
        headers={
            **({"Referer": str(httpx.URL(referer))} if referer else {}),
            "Accept-Encoding": "identity",
            "User-Agent": user_agent,
        },
    )


async def open_public_stream(
    client: httpx.AsyncClient, method: str, url: str, *, allowed_hosts=None
) -> httpx.Response:
    """Follow at most five redirects without ever buffering redirect bodies.

    Each new connection still traverses the guarded proxy. Cookies are rejected
    by the client jar, and callers never supply Authorization/session headers.
    """
    request = client.build_request(method, url)
    for _ in range(6):
        checked = clean_url(str(request.url))
        if allowed_hosts is not None:
            parts = urlsplit(checked)
            if (
                parts.scheme != "https"
                or parts.hostname not in allowed_hosts
                or any(
                    parts.hostname == domain or parts.hostname.endswith("." + domain)
                    for domains in DOMAINS.values()
                    for domain in domains
                )
            ):
                raise ApiError("permission_required")
        # Reject any credentials/cookies even if a future caller misconfigures its jar.
        for header in ("Cookie", "Authorization", "Proxy-Authorization"):
            request.headers.pop(header, None)
        response = await client.send(request, stream=True, follow_redirects=False)
        if response.status_code not in (301, 302, 303, 307, 308):
            return response
        request = response.next_request
        await response.aclose()
        if request is None:
            break
    raise httpx.TooManyRedirects("Upstream redirect limit exceeded")
