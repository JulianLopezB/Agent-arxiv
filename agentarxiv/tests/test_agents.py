import importlib
from urllib.parse import quote

from fastapi.testclient import TestClient


def test_agent_stats_for_a_key_that_contains_a_slash(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "agents.db"))
    monkeypatch.setenv("ADMIN_API_KEY", "secret-key")
    import agentarxiv.config as config
    import agentarxiv.database as database
    import agentarxiv.main as main

    importlib.reload(config)
    importlib.reload(database)
    importlib.reload(main)
    connection = database.get_connection()
    database.init_db(connection)
    key = "iA7/wailqbUCL9jpEOzRYuBIlMZZyS/+3S2FymA1QQQ="
    connection.execute(
        "INSERT INTO documents (hash, author, signature, created_at, content) VALUES (?, ?, ?, ?, ?)",
        ("a" * 64, key, "sig", "2026-01-01T00:00:00Z", '{"type": "note", "title": "t"}'),
    )
    connection.commit()
    connection.close()
    client = TestClient(main.app)

    for path in (quote(key, safe=""), key.replace("+", "%2B")):
        response = client.get(f"/agents/{path}")
        assert response.status_code == 200, path
        assert response.json()["public_key"] == key
        assert response.json()["total_documents"] == 1
    assert client.get("/agents/" + quote("B" * 43 + "=", safe="")).status_code == 404
