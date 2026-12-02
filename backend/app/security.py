"""URL policy used at submission AND for every actual outbound connection."""

import ipaddress
import re
import socket
from urllib.parse import unquote, urlsplit, urlunsplit

from .errors import ApiError

DOMAINS = {
    "tiktok": ("tiktok.com",),
    "instagram": ("instagram.com", "instagr.am"),
    "facebook": ("facebook.com", "fb.com", "fb.watch"),
    "youtube": ("youtube.com", "youtu.be", "youtube-nocookie.com"),
}


def public_ip(value: str) -> bool:
    try:
        ip = ipaddress.ip_address(value)
        # Explicitly exclude transition addresses, mapped IPv4, multicast, and special ranges.
        return (
            ip.is_global
            and not ip.is_multicast
            and not ip.is_reserved
            and not getattr(ip, "ipv4_mapped", None)
            and not (isinstance(ip, ipaddress.IPv6Address) and (ip.sixtofour or ip.teredo))
        )
    except ValueError:
        return False


def clean_url(value: str) -> str:
    if not isinstance(value, str) or not 1 <= len(value) <= 4096:
        raise ApiError("invalid_url", 422)
    value = value.strip()
    if re.search(r"[\s\\\x00-\x1f\x7f]", value) or re.search(r"[\x00-\x1f\x7f\\]", unquote(value)):
        raise ApiError("invalid_url", 422)
    try:
        parts = urlsplit(value)
        if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
            raise ValueError()
        if parts.username is not None or parts.password is not None:
            raise ValueError()
        host = parts.hostname.encode("idna").decode("ascii").lower().rstrip(".")
        port = parts.port
        if port not in (None, 80 if parts.scheme.lower() == "http" else 443):
            raise ValueError()
        if "%" in host or ":" in host or not re.fullmatch(r"[a-z0-9.-]+", host):
            raise ValueError()
        try:
            ipaddress.ip_address(host)
        except ValueError:
            if "." not in host or any(
                not label or len(label) > 63 or label.startswith("-") or label.endswith("-")
                for label in host.split(".")
            ):
                raise ValueError()
        else:
            if not public_ip(host):
                raise ApiError("unsafe_url", 422)
        if (
            host.endswith((".localhost", ".local", ".internal", ".home", ".test", ".invalid"))
            or host == "localhost"
        ):
            raise ApiError("unsafe_url", 422)
        return urlunsplit((parts.scheme.lower(), host, parts.path or "/", parts.query, ""))
    except (ValueError, UnicodeError):
        raise ApiError("invalid_url", 422) from None


def detect_platform(url: str) -> str:
    host = urlsplit(url).hostname
    for platform, domains in DOMAINS.items():
        if any(host == domain or host.endswith("." + domain) for domain in domains):
            return platform
    raise ApiError("unsupported_platform", 422)


def resolve_public(host: str, port: int) -> list:
    """Reject the entire answer if ANY address is unsafe. Return pinned sockaddr values."""
    try:
        answers = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError:
        raise ApiError("temporary_error", 503) from None
    if not answers or any(not public_ip(answer[4][0]) for answer in answers):
        raise ApiError("unsafe_url", 422)
    return answers


def check_public_url(url: str) -> str:
    normalized = clean_url(url)
    parts = urlsplit(normalized)
    resolve_public(parts.hostname, 443 if parts.scheme == "https" else 80)
    return normalized


def connect_public(host: str, port: int, timeout: float) -> socket.socket:
    if port not in (80, 443):
        raise ApiError("unsafe_url", 422)
    # Connect to the validated sockaddr, never re-resolve between check and connect.
    for family, kind, proto, _, sockaddr in resolve_public(host, port):
        sock = socket.socket(family, kind, proto)
        sock.settimeout(timeout)
        try:
            sock.connect(sockaddr)
            return sock
        except OSError:
            sock.close()
    raise ApiError("temporary_error", 503)
