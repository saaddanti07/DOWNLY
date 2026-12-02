import socket

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def public_dns(monkeypatch):
    # Test DNS fixture only; production always resolves and validates actual answers.
    monkeypatch.setattr(
        "app.security.socket.getaddrinfo",
        lambda host, port, **kwargs: [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port))
        ],
    )


@pytest.fixture
def app():
    return create_app(
        Settings(
            _env_file=None,
            rate_requests_per_minute=1000,
            rate_analyses_per_minute=100,
            rate_downloads_per_minute=100,
        )
    )


@pytest.fixture
def client(app):
    with TestClient(app) as client:
        yield client


@pytest.fixture
def transport_permission(monkeypatch):
    """Explicit permission stand-in for old transport-only tests, never autouse."""

    async def permit(*args):
        return None

    monkeypatch.setattr("app.main.reauthorize", permit)
