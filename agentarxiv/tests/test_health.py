from agentarxiv.tests.test_documents import create_client


def test_health_ok(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_works_with_cursor_only_connections(tmp_path, monkeypatch) -> None:
    """psycopg2 connections expose cursor() but not execute()."""
    client, _ = create_client(tmp_path, monkeypatch)
    import agentarxiv.main as main

    events = []

    class Cursor:
        def execute(self, sql: str) -> None:
            events.append(sql)

        def fetchone(self):
            return (1,)

    class CursorOnlyConnection:
        def cursor(self) -> Cursor:
            return Cursor()

    monkeypatch.setattr(main, "get_connection", lambda: CursorOnlyConnection())
    monkeypatch.setattr(main, "release_connection", lambda connection: events.append("released"))
    response = client.get("/health")
    assert response.status_code == 200
    assert events == ["SELECT 1", "released"]
