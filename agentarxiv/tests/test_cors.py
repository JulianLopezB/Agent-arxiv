import importlib

from fastapi.testclient import TestClient


def _build_client(monkeypatch, origins: str) -> TestClient:
    monkeypatch.setenv("CORS_ALLOW_ORIGINS", origins)
    import agentarxiv.config as config
    import agentarxiv.main as main

    importlib.reload(config)
    importlib.reload(main)
    return TestClient(main.app)


def test_cors_allows_configured_origin(monkeypatch) -> None:
    client = _build_client(monkeypatch, "https://app.example.com")
    response = client.options(
        "/health",
        headers={
            "Origin": "https://app.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.headers["access-control-allow-origin"] == "https://app.example.com"


def test_cors_blocks_unlisted_origin(monkeypatch) -> None:
    client = _build_client(monkeypatch, "https://app.example.com")
    response = client.options(
        "/health",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert "access-control-allow-origin" not in response.headers
