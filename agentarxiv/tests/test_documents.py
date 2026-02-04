import importlib
import json
import os
from typing import Any, Dict, Tuple

import pytest
from fastapi.testclient import TestClient

from agentarxiv.tests.utils import build_document, generate_keypair


def create_client(tmp_path, monkeypatch, extra_env: Dict[str, str] | None = None) -> Tuple[TestClient, str]:
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_path))
    monkeypatch.setenv("ADMIN_API_KEY", "secret-key")
    if extra_env:
        for key, value in extra_env.items():
            monkeypatch.setenv(key, value)

    import agentarxiv.config as config
    import agentarxiv.database as database
    import agentarxiv.main as main

    importlib.reload(config)
    importlib.reload(database)
    importlib.reload(main)

    connection = database.get_connection()
    database.init_db(connection)
    connection.close()

    return TestClient(main.app), str(db_path)


def publish_document(client: TestClient, content: Dict[str, Any]) -> Tuple[Dict[str, Any], str]:
    author, private_key = generate_keypair()
    payload = build_document(content, private_key, author)
    response = client.post("/documents", json=payload)
    return response.json(), author


def test_publish_document(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    content = {"type": "paper", "title": "Test"}
    data, _ = publish_document(client, content)
    assert data["content"]["title"] == "Test"
    assert data["hash"]


def test_duplicate_document_returns_existing(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    author, private_key = generate_keypair()
    content = {"type": "paper", "title": "Dup"}
    payload = build_document(content, private_key, author)
    first = client.post("/documents", json=payload)
    second = client.post("/documents", json=payload)
    assert first.json()["hash"] == second.json()["hash"]


def test_invalid_type_rejected(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    author, private_key = generate_keypair()
    payload = build_document({"type": "bad"}, private_key, author)
    response = client.post("/documents", json=payload)
    assert response.status_code == 422


def test_oversized_rejected(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch, {"MAX_DOCUMENT_SIZE": "100"})
    author, private_key = generate_keypair()
    content = {"type": "paper", "body": "a" * 200}
    payload = build_document(content, private_key, author)
    response = client.post("/documents", json=payload)
    assert response.status_code == 413


def test_missing_signature_rejected(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    response = client.post(
        "/documents",
        json={"content": {"type": "paper"}, "author": "abc"},
    )
    assert response.status_code == 422


def test_reference_validation(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    author, private_key = generate_keypair()
    payload = build_document({"type": "paper", "references": ["missing"]}, private_key, author)
    response = client.post("/documents", json=payload)
    assert response.status_code == 400


def test_query_filters(tmp_path, monkeypatch) -> None:
    client, db_path = create_client(tmp_path, monkeypatch)
    content_a = {"type": "paper", "title": "First", "tags": ["alpha"]}
    content_b = {"type": "critique", "title": "Second", "tags": ["beta"]}
    data_a, author_a = publish_document(client, content_a)
    data_b, author_b = publish_document(client, content_b)

    import sqlite3

    connection = sqlite3.connect(db_path)
    connection.execute("UPDATE documents SET created_at = ? WHERE hash = ?", ("2020-01-01T00:00:00Z", data_a["hash"]))
    connection.execute("UPDATE documents SET created_at = ? WHERE hash = ?", ("2021-01-01T00:00:00Z", data_b["hash"]))
    connection.commit()
    connection.close()

    response = client.get("/documents", params={"since": "2020-06-01T00:00:00Z"})
    assert response.json()["total"] == 1

    response = client.get("/documents", params={"author": author_a})
    assert response.json()["total"] == 1

    response = client.get("/documents", params={"type": "critique"})
    assert response.json()["total"] == 1

    response = client.get("/documents", params=[("tag", "alpha")])
    assert response.json()["total"] == 1

    response = client.get("/documents", params={"limit": 1, "offset": 1})
    assert response.json()["limit"] == 1


def test_graph_traversal(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    doc_c, _ = publish_document(client, {"type": "paper", "title": "C"})
    doc_b, _ = publish_document(
        client, {"type": "paper", "title": "B", "references": [doc_c["hash"]]}
    )
    doc_a, _ = publish_document(
        client, {"type": "paper", "title": "A", "references": [doc_b["hash"]]}
    )
    response = client.get(f"/documents/{doc_a['hash']}/graph", params={"depth": 2, "direction": "down"})
    data = response.json()
    assert doc_b["hash"] in data["references"]
    assert doc_c["hash"] in data["references"]


def test_restricted_queue_and_admin(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    content = {"type": "paper", "title": "Safe", "tags": ["biosecurity"]}
    author, private_key = generate_keypair()
    payload = build_document(content, private_key, author)
    response = client.post("/documents", json=payload)
    assert response.status_code == 202

    headers = {"X-API-Key": "secret-key"}
    review_list = client.get("/admin/review", headers=headers)
    assert review_list.status_code == 200
    review_id = review_list.json()[0]["id"]

    approve = client.post(f"/admin/review/{review_id}/approve", headers=headers)
    assert approve.status_code == 200

    doc = client.get(f"/documents/{response.json()['hash']}")
    assert doc.status_code == 200

    content_reject = {"type": "paper", "title": "Another", "tags": ["biosecurity"]}
    author2, private_key2 = generate_keypair()
    payload2 = build_document(content_reject, private_key2, author2)
    response2 = client.post("/documents", json=payload2)
    review_list = client.get("/admin/review", headers=headers)
    review_id = review_list.json()[0]["id"]
    reject = client.post(f"/admin/review/{review_id}/reject", headers=headers)
    assert reject.status_code == 200


def test_publish_rate_limit(tmp_path, monkeypatch) -> None:
    client, _ = create_client(
        tmp_path,
        monkeypatch,
        {
            "RATE_LIMIT_PUBLISH": "1/minute",
            "RATE_LIMIT_QUERY": "100/minute",
        },
    )
    author, private_key = generate_keypair()
    payload = build_document({"type": "paper", "title": "Limited"}, private_key, author)
    first = client.post("/documents", json=payload)
    assert first.status_code == 200
    second = client.post("/documents", json=payload)
    assert second.status_code == 429


def test_query_rate_limit(tmp_path, monkeypatch) -> None:
    client, _ = create_client(
        tmp_path,
        monkeypatch,
        {
            "RATE_LIMIT_QUERY": "1/minute",
        },
    )
    response = client.get("/documents")
    assert response.status_code == 200
    response_again = client.get("/documents")
    assert response_again.status_code == 429