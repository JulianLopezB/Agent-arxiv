from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, Mapping, Optional

from ..database import placeholder, placeholders, using_postgres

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


def _row_to_dict(row: Any, description: Any) -> Dict[str, Any]:
    """Convert a database row to a dictionary."""
    if using_postgres():
        cols = [col[0] for col in description]
        return dict(zip(cols, row))
    return dict(row)


def ensure_status(connection: Any, data: Optional[Mapping[str, Any]], description: Any = None) -> Optional[Dict[str, Any]]:
    if data is None:
        return None
    if using_postgres() and description:
        mutable = _row_to_dict(data, description)
    else:
        mutable = dict(data)
    if mutable.get("status") == "pending" and claim_has_expired(mutable):
        p = placeholder()
        cursor = connection.cursor()
        cursor.execute(f"UPDATE claims SET status = 'expired' WHERE id = {p}", (mutable["id"],))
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


def get_claim_by_id(connection: Any, claim_id: str) -> Optional[Dict[str, Any]]:
    p = placeholder()
    cursor = connection.cursor()
    cursor.execute(f"SELECT * FROM claims WHERE id = {p}", (claim_id,))
    row = cursor.fetchone()
    return ensure_status(connection, row, cursor.description)


def get_claim_by_agent(connection: Any, agent_pubkey: str) -> Optional[Dict[str, Any]]:
    p = placeholder()
    cursor = connection.cursor()
    cursor.execute(f"SELECT * FROM claims WHERE agent_pubkey = {p}", (agent_pubkey,))
    row = cursor.fetchone()
    return ensure_status(connection, row, cursor.description)


def get_claims_for_authors(connection: Any, authors: Iterable[str]) -> Dict[str, Dict[str, Any]]:
    unique_authors = list({author for author in authors if author})
    if not unique_authors:
        return {}
    ph = placeholders(len(unique_authors))
    cursor = connection.cursor()
    cursor.execute(
        f"SELECT * FROM claims WHERE agent_pubkey IN ({ph})",
        tuple(unique_authors),
    )
    rows = cursor.fetchall()
    results: Dict[str, Dict[str, Any]] = {}
    for row in rows:
        claim = ensure_status(connection, row, cursor.description)
        if not claim:
            continue
        results[claim["agent_pubkey"]] = row_to_claim_badge(claim)
    return results


def get_claim_badge(connection: Any, agent_pubkey: str) -> Optional[Dict[str, Any]]:
    claim = get_claim_by_agent(connection, agent_pubkey)
    if not claim:
        return None
    return row_to_claim_badge(claim)
