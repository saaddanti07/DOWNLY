"""TikTok recognition; no watermark removal or unofficial content scraping."""

from .base import PlatformAdapter, match


class TikTokAdapter(PlatformAdapter):
    platform = "tiktok"
    hosts = ("tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com")
    official_url = "https://www.tiktok.com/"
    documentation_url = "https://developers.tiktok.com/"
    url_formats = (
        "tiktok.com/@CREATOR/video/NUMERIC_ID",
        "vm.tiktok.com/CODE",
        "vt.tiktok.com/CODE",
        "tiktok.com/t/CODE",
    )

    def parse(self, url):
        url, parts, _ = self.parts(url)
        path = parts.path.rstrip("/")
        if parts.hostname in ("vm.tiktok.com", "vt.tiktok.com"):
            if match(r"/[A-Za-z0-9_-]{1,128}", path):
                return self.ref(url, None)
        else:
            found = match(r"/@[A-Za-z0-9_.]{1,64}/video/([0-9]{1,30})", path)
            if found:
                return self.ref(url, found[1])
            if match(r"/t/[A-Za-z0-9_-]{1,128}", path):
                return self.ref(url, None)
        raise self.error("unsupported_url")
