"""Instagram recognition. Meta account/media permissions are not inferred."""

from .base import PlatformAdapter, match


class InstagramAdapter(PlatformAdapter):
    platform = "instagram"
    hosts = (
        "instagram.com",
        "www.instagram.com",
        "m.instagram.com",
        "instagr.am",
        "www.instagr.am",
    )
    official_url = "https://accountscenter.instagram.com/info_and_permissions/"
    documentation_url = "https://developers.facebook.com/docs/instagram-platform/"
    url_formats = (
        "instagram.com/p/SHORTCODE",
        "instagram.com/reel/SHORTCODE",
        "instagram.com/reels/SHORTCODE",
        "instagram.com/tv/SHORTCODE",
        "instagram.com/stories/CREATOR/NUMERIC_ID",
    )

    def parse(self, url):
        url, parts, _ = self.parts(url)
        path = parts.path.rstrip("/")
        found = match(r"/(?:p|reel|reels|tv)/([A-Za-z0-9_-]{1,64})", path)
        if found:
            return self.ref(url, "post:" + found[1])
        found = match(r"/stories/[A-Za-z0-9_.]{1,64}/([0-9]{1,30})", path)
        if found:
            return self.ref(url, "story:" + found[1])
        raise self.error("unsupported_url")
