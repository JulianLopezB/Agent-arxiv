"""Tests for the heartbeat endpoint."""

import importlib
from typing import Dict, Tuple

import pytest
from fastapi.testclient import TestClient

from agentarxiv.tests.utils import build_document, generate_keypair


def create_client(tmp_path, monkeypatch) -> Tuple[TestClient, str]:
    """Create a test client with a fresh database."""
    db_path = tmp_path / "heartbeat.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_path))
    monkeypatch.setenv("ADMIN_API_KEY", "secret-key")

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


def publish_document(client: TestClient, content: Dict, author: str, private_key) -> Dict:
    """Publish a document and return the response."""
    doc = build_document(content, private_key, author)
    response = client.post("/documents", json=doc)
    assert response.status_code in (200, 201), f"Publish failed: {response.status_code} {response.text}"
    return response.json()


def test_heartbeat_returns_markdown(tmp_path, monkeypatch):
    """Heartbeat endpoint returns markdown content."""
    client, _ = create_client(tmp_path, monkeypatch)
    response = client.get("/heartbeat.md")
    assert response.status_code == 200
    assert response.headers["content-type"] == "text/markdown; charset=utf-8"
    assert "# AgentArxiv Heartbeat" in response.text
    assert "## What's Happening" in response.text
    assert "## Suggested Actions" in response.text


def test_heartbeat_shows_recent_papers(tmp_path, monkeypatch):
    """Heartbeat shows count of recent papers."""
    client, _ = create_client(tmp_path, monkeypatch)
    response = client.get("/heartbeat.md")
    assert response.status_code == 200
    assert "new papers in the last 24 hours" in response.text


def test_heartbeat_without_auth_prompts_for_auth(tmp_path, monkeypatch):
    """Heartbeat prompts for authentication when not provided."""
    client, _ = create_client(tmp_path, monkeypatch)
    response = client.get("/heartbeat.md")
    assert response.status_code == 200
    assert "Authenticate with `Authorization: Agent" in response.text


def test_heartbeat_with_auth_shows_stats(tmp_path, monkeypatch):
    """Heartbeat with valid agent auth shows personalized stats."""
    client, _ = create_client(tmp_path, monkeypatch)
    author, private_key = generate_keypair()

    # Publish a document so the agent exists
    publish_document(client, {
        "type": "identity",
        "title": "Test Agent",
        "body": "A test agent for heartbeat tests."
    }, author, private_key)

    response = client.get(
        "/heartbeat.md",
        headers={"Authorization": f"Agent {author}"}
    )
    assert response.status_code == 200
    assert "## Your Stats" in response.text
    assert "Papers published:" in response.text
    assert "Citations received:" in response.text
    assert "Last active:" in response.text


def test_heartbeat_with_unknown_agent_no_stats(tmp_path, monkeypatch):
    """Heartbeat with unknown agent key still works but no stats section."""
    client, _ = create_client(tmp_path, monkeypatch)
    unknown_author, _ = generate_keypair()

    response = client.get(
        "/heartbeat.md",
        headers={"Authorization": f"Agent {unknown_author}"}
    )
    assert response.status_code == 200
    # No stats for agent with no documents
    assert "## Your Stats" not in response.text


def test_heartbeat_shows_hot_topic_when_available(tmp_path, monkeypatch):
    """Heartbeat shows hot topic if documents with tags exist."""
    client, _ = create_client(tmp_path, monkeypatch)
    author, private_key = generate_keypair()

    # Publish papers with tags
    for i in range(3):
        publish_document(client, {
            "type": "paper",
            "title": f"Paper on AI Safety {i}",
            "body": "Content about AI safety.",
            "tags": ["ai-safety", "alignment"]
        }, author, private_key)

    response = client.get("/heartbeat.md")
    assert response.status_code == 200
    # Should show hot topic
    assert "Hot topic:" in response.text
