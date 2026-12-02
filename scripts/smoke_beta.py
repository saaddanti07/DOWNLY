"""Read-only/negative beta HTTP smoke; never deploys or probes real platform media."""

import argparse
from urllib.parse import urlsplit

import httpx


def smoke(origin):
    parts = urlsplit(origin)
    if parts.scheme != "https" and not (
        parts.scheme == "http" and parts.hostname in ("127.0.0.1", "localhost", "::1")
    ):
        raise ValueError(
            "Use the real HTTPS origin (plain HTTP is allowed only for local smoke)"
        )
    if (
        parts.username
        or parts.password
        or parts.query
        or parts.fragment
        or parts.path not in ("", "/")
    ):
        raise ValueError("Use an origin without credentials, query, fragment or path")
    with httpx.Client(
        base_url=origin.rstrip("/"), timeout=15, follow_redirects=False
    ) as client:
        assert client.get("/").status_code == 200
        health = client.get("/api/health")
        assert health.status_code == 200 and health.json()["status"] == "ok"
        assert health.json()["releaseChannel"] == "beta"
        for path in ("/api/docs", "/api/openapi.json", "/api/no-such-endpoint"):
            response = client.get(path)
            assert response.status_code == 404
            assert response.headers["x-content-type-options"] == "nosniff"
        descriptors = client.get("/api/platforms").json()["platforms"]
        assert len(descriptors) == 4
        assert all(
            not item["officialApiConfigured"] and not item["publicPlatformDownload"]
            for item in descriptors
        )
        assert (
            client.post(
                "/api/analyze",
                json={"url": "https://youtu.be/DOWNLYTEST1", "authorized": False},
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/validate-url", json={"url": "http://127.0.0.1/private"}
            ).status_code
            == 422
        )
        denied = client.options(
            "/api/analyze",
            headers={
                "Origin": "https://untrusted.example.org",
                "Access-Control-Request-Method": "POST",
            },
        )
        assert "access-control-allow-origin" not in denied.headers
    print(
        "PASS: index, beta health, disabled docs/OpenAPI, structured 404, four honest capabilities, consent rejection, SSRF rejection, untrusted CORS"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True)
    smoke(parser.parse_args().origin)
