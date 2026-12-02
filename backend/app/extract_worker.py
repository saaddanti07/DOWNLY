"""Isolated yt-dlp worker. stdin/stdout JSON only; no cookies/config/plugins/JS runtimes.

The socket guard disallows bypassing the parent's SSRF-filtering proxy. Combined
with a hard process timeout and Linux resource limits, extraction is bounded.
No media, external downloader, ffmpeg or remote challenge solver is invoked.
"""

import json
import os
import socket
import sys


def main():
    request = json.loads(sys.stdin.read(16384))
    if sys.platform == "linux":
        import resource

        resource.setrlimit(resource.RLIMIT_AS, (384 * 1024**2, 384 * 1024**2))
        resource.setrlimit(resource.RLIMIT_CPU, (35, 35))
        resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
        resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))
    os.environ.clear()  # No credentials, proxy settings or cloud secrets in extractor env.
    sys.dont_write_bytecode = True
    original_connect = socket.socket.connect

    def guarded_connect(sock, address):
        if not isinstance(address, tuple) or address[:2] != ("127.0.0.1", request["proxy_port"]):
            raise OSError("Direct extractor network access denied")
        return original_connect(sock, address)

    socket.socket.connect = guarded_connect
    socket.socket.connect_ex = lambda *args: (_ for _ in ()).throw(OSError("connect_ex denied"))

    import yt_dlp
    from yt_dlp.globals import plugin_dirs

    plugin_dirs.value = []

    def no_subprocess(event, args):
        if event in ("subprocess.Popen", "os.system", "os.posix_spawn", "os.exec", "os.fork"):
            raise RuntimeError("External processes are disabled")

    sys.addaudithook(no_subprocess)
    from yt_dlp.utils import DownloadError

    class SilentLogger:
        def debug(self, *args):
            pass

        def warning(self, *args):
            pass

        def error(self, *args):
            pass

    options = {
        "proxy": request["proxy_url"],
        "socket_timeout": request["socket_timeout"],
        "quiet": True,
        "no_warnings": True,
        "logger": SilentLogger(),
        "skip_download": True,
        "noplaylist": True,
        "playlistend": 1,
        "cachedir": False,
        "cookiefile": None,
        "cookiesfrombrowser": None,
        "usenetrc": False,
        "retries": 0,
        "extractor_retries": 0,
        "geo_bypass": False,
        "ignore_no_formats_error": True,
        "allow_unplayable_formats": False,
        "check_formats": False,
        "remote_components": set(),
        "js_runtimes": {},
        "allowed_extractors": [
            "(?i)youtube.*",
            "(?i)tiktok.*",
            "(?i)instagram.*",
            "(?i)facebook.*",
        ],
    }
    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            # Reject anonymous cookies too; never establish a platform session.
            from http.cookiejar import DefaultCookiePolicy

            class RejectCookies(DefaultCookiePolicy):
                def set_ok(self, cookie, request):
                    return False

                def return_ok(self, cookie, request):
                    return False

            ydl.cookiejar.set_policy(RejectCookies())
            ydl.cookiejar.set_cookie = lambda *args, **kwargs: None
            info = ydl.extract_info(request["url"], download=False)
            if not info or info.get("_type", "video") != "video":
                result = {"error": "processing_failed"}
            else:
                fields = (
                    "id",
                    "title",
                    "duration",
                    "availability",
                    "age_limit",
                    "is_live",
                    "live_status",
                    "has_drm",
                )
                result = {key: info.get(key) for key in fields}
                formats = info.get("formats") or [info]
                keys = (
                    "format_id",
                    "url",
                    "ext",
                    "protocol",
                    "vcodec",
                    "acodec",
                    "height",
                    "filesize",
                    "has_drm",
                    "fragments",
                )
                result["formats"] = []
                for fmt in formats[:150]:
                    item = {key: fmt.get(key) for key in keys}
                    headers = (
                        fmt.get("http_headers")
                        or info.get("http_headers")
                        or ydl.params.get("http_headers")
                        or {}
                    )
                    item["user_agent"] = headers.get("User-Agent")
                    result["formats"].append(item)
    except DownloadError as exc:
        # Map upstream diagnostics to fixed codes; never return or log raw errors/tokens.
        message = str(exc).lower()
        if any(
            word in message
            for word in (
                "private",
                "login",
                "log in",
                "sign in",
                "restricted",
                "age-restricted",
                "age restricted",
                "confirm your age",
                "members-only",
                "drm",
                "403",
                "not available in your country",
                "permission",
            )
        ):
            code = "restricted_content"
        elif any(
            word in message
            for word in ("timed out", "429", "502", "503", "temporary", "unable to download")
        ):
            code = "temporary_error"
        else:
            code = "processing_failed"
        result = {"error": code}
    except Exception:
        result = {"error": "processing_failed"}
    output = json.dumps(result, ensure_ascii=True)
    if len(output) > 1024 * 1024:
        output = '{"error":"processing_failed"}'
    sys.stdout.write(output)


if __name__ == "__main__":
    main()
