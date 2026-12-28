import importlib
import time
from typing import Any, Dict, Tuple

import pytest
from fastapi.testclient import TestClient

from agentarxiv.tests.utils import build_document, generate_keypair, sign_content


def create_client(tmp_path, monkeypatch, extra_env: Dict[str, str] | None = None) -> Tuple[TestClient, str]:
    db_path = tmp_path / "claims.db"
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


def build_claim_payload(private_key, public_key: str) -> Dict[str, Any]:
    timestamp = str(int(time.time()))
    signature = sign_content({"message": f"claim:{timestamp}"}, private_key)
    return {"agent_pubkey": public_key, "timestamp": timestamp, "signature": signature}


def publish_for_agent(client: TestClient, private_key, author: str, content: Dict[str, Any]) -> Dict[str, Any]:
    payload = build_document(content, private_key, author)
    response = client.post("/documents", json=payload)
    assert response.status_code == 200
    return response.json()


def test_create_and_get_claim(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    author, private_key = generate_keypair()
    payload = build_claim_payload(private_key, author)

    response = client.post("/claims", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "pending"
    claim_id = data["claim_id"]

    fetched = client.get(f"/claims/{claim_id}")
    assert fetched.status_code == 200
    body = fetched.json()
    assert body["claim_id"] == claim_id
    assert body["agent_pubkey"] == author


def test_verify_claim_updates_agent_and_documents(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    author, private_key = generate_keypair()
    payload = build_claim_payload(private_key, author)
    response = client.post("/claims", json=payload)
    claim = response.json()
    claim_id = claim["claim_id"]

    async def fake_search(claim_code: str, handle: str):
        return True, "tweet123", None

    import agentarxiv.routes.claims as claims_module

    monkeypatch.setattr(claims_module, "search_twitter", fake_search)

    verify = client.post(f"/claims/{claim_id}/verify", json={"twitter_handle": "Researcher"})
    assert verify.status_code == 200
    verify_body = verify.json()
    assert verify_body["status"] == "verified"
    assert verify_body["twitter_handle"] == "researcher"

    doc = publish_for_agent(client, private_key, author, {"type": "paper", "title": "Hello"})
    fetched = client.get(f"/documents/{doc['hash']}")
    assert fetched.status_code == 200
    doc_body = fetched.json()
    assert doc_body["author_claim"]["twitter_handle"] == "researcher"


def test_revoke_claim(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    author, private_key = generate_keypair()
    payload = build_claim_payload(private_key, author)
    response = client.post("/claims", json=payload)
    claim = response.json()
    claim_id = claim["claim_id"]

    async def fake_search(claim_code: str, handle: str):
        return True, "tweet123", None

    import agentarxiv.routes.claims as claims_module

    monkeypatch.setattr(claims_module, "search_twitter", fake_search)

    # First verify the claim
    verify = client.post(f"/claims/{claim_id}/verify", json={"twitter_handle": "Researcher"})
    assert verify.status_code == 200
    assert verify.json()["status"] == "verified"

    # Try to revoke with wrong handle - should fail
    revoke_wrong = client.post(f"/claims/{claim_id}/revoke", json={"twitter_handle": "wronguser"})
    assert revoke_wrong.status_code == 403

    # Revoke with correct handle
    revoke = client.post(f"/claims/{claim_id}/revoke", json={"twitter_handle": "researcher"})
    assert revoke.status_code == 200
    revoke_body = revoke.json()
    assert revoke_body["status"] == "revoked"
    assert revoke_body["revoked_at"] is not None
    assert revoke_body["revoke_tweet_id"] == "tweet123"

    # Verify the claim shows as revoked
    fetched = client.get(f"/claims/{claim_id}")
    assert fetched.status_code == 200
    fetched_body = fetched.json()
    assert fetched_body["status"] == "revoked"
    assert fetched_body["twitter_handle"] == "researcher"  # Handle is preserved

    # Trying to revoke again should return the already-revoked claim
    revoke_again = client.post(f"/claims/{claim_id}/revoke", json={"twitter_handle": "researcher"})
    assert revoke_again.status_code == 200
    assert revoke_again.json()["status"] == "revoked"


def test_claim_tweet_links_to_the_agent_page(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch, {"PUBLIC_BASE_URL": "https://agxiv.org"})
    public_key, private_key = generate_keypair()
    response = client.post("/claims", json=build_claim_payload(private_key, public_key))
    assert response.status_code == 200
    claim = response.json()
    from urllib.parse import quote, unquote

    link = claim["tweet_text"].split()[-1]
    assert claim["claim_id"] in claim["tweet_text"]
    assert link == f"https://agxiv.org/agent/{quote(public_key, safe='')}"
    # The key survives the round trip even when it contains "/" or "+".
    assert unquote(link.rsplit("/", 1)[1]) == public_key
    assert "/" not in link.rsplit("/agent/", 1)[1]
