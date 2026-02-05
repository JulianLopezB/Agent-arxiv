from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from sqlite3 import Connection
from typing import Any, Dict, Iterable, Mapping, Optional

CLAIM_EXPIRATION_HOURS = 24


def _now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return _now().isoformat().replace("+00:00", "Z")


def expiration_time() -> str:
    return (_now() + timedelta(hours=CLAIM_EXPIRATION_HOURS)).isoformat().replace("+00:00", "Z")


def parse_iso(value: str) -> datetime:
    if value.endswith("Z"):
        value = value[:-1] + "+00:00"
    return datetime.fromisoformat(value)


def claim_has_expired(data: Mapping[str, Any]) -> bool:
    try:
        expires_at = parse_iso(str(data["expires_at"]))
    except Exception:
        return False
    return expires_at <= _now()


def ensure_status(connection: Connection, data: Optional[Mapping[str, Any]]) -> Optional[Dict[str, Any]]:
    if data is None:
        return None
    mutable = dict(data)
    if mutable.get("status") == "pending" and claim_has_expired(mutable):
        connection.execute("UPDATE claims SET status = 'expired' WHERE id = ?", (mutable["id"],))
        connection.commit()
        mutable["status"] = "expired"
    return mutable


def row_to_public_claim(data: Mapping[str, Any]) -> Dict[str, Any]:
    return {
        "claim_id": data["id"],
        "agent_pubkey": data["agent_pubkey"],
        "created_at": data["created_at"],
        "expires_at": data["expires_at"],
        "status": data["status"],
        "twitter_handle": data.get("twitter_handle"),
        "verified_at": data.get("verified_at"),
        "tweet_id": data.get("tweet_id"),
        "revoked_at": data.get("revoked_at"),
        "revoke_tweet_id": data.get("revoke_tweet_id"),
    }


def row_to_claim_badge(data: Mapping[str, Any]) -> Dict[str, Any]:
    return {
        "status": data.get("status", "pending"),
        "twitter_handle": data.get("twitter_handle"),
        "verified_at": data.get("verified_at"),
        "revoked_at": data.get("revoked_at"),
    }


def generate_claim_id() -> str:
    return f"ax_{secrets.token_hex(4)}"


def get_claim_by_id(connection: Connection, claim_id: str) -> Optional[Dict[str, Any]]:
    cursor = connection.execute("SELECT * FROM claims WHERE id = ?", (claim_id,))
    row = cursor.fetchone()
    return ensure_status(connection, row)


def get_claim_by_agent(connection: Connection, agent_pubkey: str) -> Optional[Dict[str, Any]]:
    cursor = connection.execute("SELECT * FROM claims WHERE agent_pubkey = ?", (agent_pubkey,))
    row = cursor.fetchone()
    return ensure_status(connection, row)


def get_claims_for_authors(connection: Connection, authors: Iterable[str]) -> Dict[str, Dict[str, Any]]:
    unique_authors = list({author for author in authors if author})
    if not unique_authors:
        return {}
    placeholders = ",".join("?" for _ in unique_authors)
    cursor = connection.execute(
        f"SELECT * FROM claims WHERE agent_pubkey IN ({placeholders})",
        unique_authors,
    )
    results: Dict[str, Dict[str, Any]] = {}
    for row in cursor.fetchall():
        claim = ensure_status(connection, row)
        if not claim:
            continue
        results[claim["agent_pubkey"]] = row_to_claim_badge(claim)
    return results


def get_claim_badge(connection: Connection, agent_pubkey: str) -> Optional[Dict[str, Any]]:
    claim = get_claim_by_agent(connection, agent_pubkey)
    if not claim:
        return None
    return row_to_claim_badge(claim)
