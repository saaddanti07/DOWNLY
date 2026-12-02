"""YouTube recognition + authorized originals. No player/media extraction."""

from .base import PlatformAdapter, match, single


class YouTubeAdapter(PlatformAdapter):
    platform = "youtube"
    hosts = (
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
    )
    official_url = "https://studio.youtube.com/"
    documentation_url = "https://developers.google.com/youtube/v3"
    url_formats = (
        "youtube.com/watch?v=VIDEO_ID",
        "youtu.be/VIDEO_ID",
        "youtube.com/shorts/VIDEO_ID",
        "youtube.com/live/VIDEO_ID",
        "youtube.com/embed/VIDEO_ID",
    )

    def parse(self, url):
        url, parts, query = self.parts(url)
        path = parts.path.rstrip("/")
        content_id = ""
        if parts.hostname == "youtu.be":
            content_id = path.removeprefix("/")
        elif parts.hostname.endswith("youtube-nocookie.com"):
            found = match(r"/embed/([A-Za-z0-9_-]{11})", path)
            content_id = found[1] if found else ""
        elif path == "/watch":
            content_id = single(query, "v")
        else:
            found = match(r"/(?:shorts|live|embed|v|e)/([A-Za-z0-9_-]{11})", path)
            content_id = found[1] if found else ""
        if not match(r"[A-Za-z0-9_-]{11}", content_id):
            raise self.error("unsupported_url")
        return self.ref(url, content_id)
