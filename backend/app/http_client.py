from http.cookiejar import CookieJar, DefaultCookiePolicy

import httpx

from .security import clean_url


class RejectCookies(DefaultCookiePolicy):
    def set_ok(self, cookie, request):
        return False

    def return_ok(self, cookie, request):
        return False


def public_client(
    proxy_url: str, timeout: float, referer: str, user_agent: str = "DOWNLY/0.2"
) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        proxy=proxy_url,
        trust_env=False,
        timeout=timeout,
        follow_redirects=False,
        max_redirects=5,
        cookies=CookieJar(policy=RejectCookies()),
        headers={
            "Referer": str(httpx.URL(referer)),
            "Accept-Encoding": "identity",
            "User-Agent": user_agent,
        },
    )


async def open_public_stream(client: httpx.AsyncClient, method: str, url: str) -> httpx.Response:
    """Follow at most five redirects without ever buffering redirect bodies.

    Each new connection still traverses the guarded proxy. Cookies are rejected
    by the client jar, and callers never supply Authorization/session headers.
    """
    request = client.build_request(method, url)
    for _ in range(6):
        clean_url(str(request.url))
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
