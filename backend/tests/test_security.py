import socket
from unittest.mock import Mock

import pytest

from app.errors import ApiError
from app.security import clean_url, connect_public, detect_platform, public_ip, resolve_public


@pytest.mark.parametrize(
    "value",
    [
        "",
        "youtube.com/watch?v=x",
        "file:///etc/passwd",
        "ftp://youtube.com/x",
        "https://user:pass@youtube.com/x",
        "https://youtube.com:8443/x",
        "https://youtube.com\\@127.0.0.1/x",
        "https://youtube.com/%0d%0aHost:evil",
        "http://localhost/x",
        "http://127.0.0.1/x",
        "http://[::1]/",
        "http://169.254.169.254/latest/meta-data",
        "http://10.0.0.1/",
        "https://a.internal/x",
        "https://a.local/x",
        "https://%31%32%37.0.0.1/x",
    ],
)
def test_rejects_unsafe_and_malformed_urls(value):
    with pytest.raises(ApiError):
        clean_url(value)


@pytest.mark.parametrize(
    "ip",
    [
        "127.0.0.1",
        "0.0.0.0",
        "10.0.0.1",
        "172.16.0.1",
        "192.168.1.1",
        "169.254.169.254",
        "100.64.0.1",
        "224.0.0.1",
        "255.255.255.255",
        "::1",
        "::",
        "fc00::1",
        "fe80::1",
        "ff02::1",
        "::ffff:127.0.0.1",
        "2002:7f00:1::",
        "2001:0000:4136:e378:8000:63bf:3fff:fdd2",
        "192.0.2.1",
    ],
)
def test_nonpublic_addresses_rejected(ip):
    assert not public_ip(ip)


@pytest.mark.parametrize("ip", ["8.8.8.8", "93.184.216.34", "2606:4700:4700::1111"])
def test_public_addresses_accepted(ip):
    assert public_ip(ip)


def test_platforms_and_subdomain_boundaries():
    assert detect_platform(clean_url("HTTPS://WWW.YouTube.com:443/watch?v=x#t=3")) == "youtube"
    assert (
        clean_url("HTTPS://WWW.YouTube.com:443/watch?v=x#t=3")
        == "https://www.youtube.com/watch?v=x"
    )
    for url in [
        "https://youtube.com.evil.com/x",
        "https://notyoutube.com/x",
        "https://youtube.com@evil.com/x",
        "https://vimeo.com/123",
    ]:
        with pytest.raises(ApiError):
            detect_platform(clean_url(url))
    for url, expected in [
        ("https://vm.tiktok.com/a", "tiktok"),
        ("https://instagram.com/reel/a", "instagram"),
        ("https://fb.watch/a", "facebook"),
    ]:
        assert detect_platform(clean_url(url)) == expected


def test_dns_rebinding_mixed_answers_blocked(monkeypatch):
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *args, **kwargs: [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("8.8.8.8", 443)),
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 443)),
        ],
    )
    with pytest.raises(ApiError, match="unsafe_url"):
        resolve_public("www.youtube.com", 443)


@pytest.mark.parametrize("host", ["2130706433", "0177.0.0.1", "0x7f000001"])
def test_obfuscated_ip_answers_still_checked(monkeypatch, host):
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *args, **kwargs: [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 80)),
        ],
    )
    with pytest.raises(ApiError):
        resolve_public(host, 80)


def test_actual_connection_uses_pinned_sockaddr_not_second_dns_lookup(monkeypatch):
    dns = Mock(return_value=[(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))])
    sock = Mock()
    monkeypatch.setattr(socket, "getaddrinfo", dns)
    monkeypatch.setattr(socket, "socket", Mock(return_value=sock))
    assert connect_public("www.youtube.com", 443, 3) is sock
    dns.assert_called_once()
    sock.connect.assert_called_once_with(("93.184.216.34", 443))


def test_private_dns_answer_never_opens_socket(monkeypatch):
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *args, **kwargs: [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.1.2.3", 443)),
        ],
    )
    sock = Mock()
    monkeypatch.setattr(socket, "socket", sock)
    with pytest.raises(ApiError):
        connect_public("www.youtube.com", 443, 2)
    sock.assert_not_called()
