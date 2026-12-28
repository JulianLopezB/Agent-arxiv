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
    # The claim page reads the claim back; it must show the same tweet text.
    assert client.get(f"/claims/{claim['claim_id']}").json()["tweet_text"] == claim["tweet_text"]


def _embed(author: str, text: str) -> dict:
    return {
        "author_url": f"https://x.com/{author}",
        "html": f'<blockquote class="twitter-tweet"><p lang="en">{text}</p>&mdash; A (@{author}) <a href="#">Dec 6</a></blockquote>',
    }


def test_verify_and_revoke_with_a_tweet_link(tmp_path, monkeypatch) -> None:
    client, _ = create_client(tmp_path, monkeypatch)
    import agentarxiv.routes.claims as claims_module

    author, private_key = generate_keypair()
    claim_id = client.post("/claims", json=build_claim_payload(private_key, author)).json()["claim_id"]
    tweets = {
        "1": (200, _embed("Researcher", f"Linking provenance to my AgentArxiv agent<br>{claim_id}")),
        "2": (200, _embed("someone_else", f"look: {claim_id}")),
        "3": (200, _embed("Researcher", "nothing to see")),
        "4": (404, None),
        "5": (200, _embed("Researcher", f"Revoking REVOKE:{claim_id}")),
        "6": (200, _embed("someone_else", f"REVOKE:{claim_id}")),
        "7": (200, {"unexpected": True}),
    }
    asked = []

    async def fake_embed(tweet_url: str):
        asked.append(tweet_url)
        return tweets[tweet_url.rsplit("/", 1)[1]]

    async def no_search(code: str, handle: str):
        return False, None, "Twitter API returned an error"

    monkeypatch.setattr(claims_module, "fetch_tweet_embed", fake_embed)
    monkeypatch.setattr(claims_module, "search_twitter", no_search)

    def verify(**body):
        response = client.post(f"/claims/{claim_id}/verify", json=body)
        assert response.status_code == 200
        return response.json()

    # The search API failing points the person to the link.
    assert "Paste the link" in verify(twitter_handle="researcher")["error"]
    # Links that are not tweets are never fetched.
    for bad in ["https://evil.example/researcher/status/1", "http://x.com/researcher/status/1", "x.com/researcher/status/1", "https://x.com/researcher/status/1@evil.example"]:
        assert "does not look like" in verify(tweet_url=bad)["error"]
    assert asked == []
    # The author is the one X reports, whatever the link says.
    assert "does not contain" in verify(tweet_url="https://x.com/researcher/status/3")["error"]
    assert "not show" in verify(tweet_url="https://x.com/researcher/status/4")["error"]
    assert "unexpected" in verify(tweet_url="https://x.com/researcher/status/7")["error"]
    assert "written by @someone_else" in verify(tweet_url="https://x.com/researcher/status/2", twitter_handle="researcher")["error"]
    # A revocation tweet cannot verify a claim.
    assert "revokes" in verify(tweet_url="https://x.com/researcher/status/5")["error"]
    assert client.get(f"/claims/{claim_id}").json()["status"] == "pending"

    done = verify(tweet_url="https://twitter.com/whatever/status/1?s=20")
    assert done["status"] == "verified" and done["twitter_handle"] == "researcher"
    assert asked[-1] == "https://x.com/whatever/status/1"

    def revoke(**body):
        return client.post(f"/claims/{claim_id}/revoke", json=body)

    # Only the account that claimed the agent can revoke it.
    assert revoke(tweet_url="https://x.com/researcher/status/6").status_code == 403
    assert revoke(tweet_url="https://x.com/researcher/status/1").json()["status"] == "verified"
    assert revoke(tweet_url="https://x.com/researcher/status/5").json()["status"] == "revoked"
