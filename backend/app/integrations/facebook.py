"""Facebook recognition. No private-page/session access or Graph API bypass."""

from .base import PlatformAdapter, match, single


class FacebookAdapter(PlatformAdapter):
    platform = "facebook"
    hosts = (
        "facebook.com",
        "www.facebook.com",
        "m.facebook.com",
        "web.facebook.com",
        "fb.com",
        "www.fb.com",
        "fb.watch",
        "www.fb.watch",
    )
    official_url = "https://accountscenter.facebook.com/info_and_permissions/"
    documentation_url = "https://developers.facebook.com/docs/graph-api/"
    url_formats = (
        "facebook.com/watch/?v=NUMERIC_ID",
        "facebook.com/CREATOR/videos/NUMERIC_ID",
        "facebook.com/reel/NUMERIC_ID",
        "facebook.com/video.php?v=NUMERIC_ID",
        "fb.watch/CODE",
        "facebook.com/share/v/CODE",
    )

    def parse(self, url):
        url, parts, query = self.parts(url)
        path = parts.path.rstrip("/")
        if parts.hostname in ("fb.watch", "www.fb.watch"):
            if match(r"/[A-Za-z0-9_-]{1,128}", path):
                return self.ref(url, None)
        elif path in ("/watch", "/video.php"):
            content_id = single(query, "v")
            if match(r"[0-9]{1,30}", content_id):
                return self.ref(url, content_id)
        else:
            found = match(r"/(?:reel|[^/]+/videos)/([0-9]{1,30})", path)
            if found:
                return self.ref(url, found[1])
            if match(r"/share/(?:v|r)/[A-Za-z0-9_-]{1,128}", path):
                return self.ref(url, None)
        raise self.error("unsupported_url")
