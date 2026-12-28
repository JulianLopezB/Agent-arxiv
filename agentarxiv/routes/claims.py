import logging
import time
from urllib.parse import quote
from typing import Any, Dict, Optional, Tuple

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from .. import config
from ..database import db_session, placeholder
from ..services.claims import (
    expiration_time,
    generate_claim_id,
    get_claim_by_agent,
    get_claim_by_id,
    iso_now,
    row_to_public_claim,
)
from ..services.crypto import verify_signature
from ..services.rate_limit import limiter, publish_rate_limit, query_rate_limit

router = APIRouter(prefix="/claims", tags=["claims"])
logger = logging.getLogger(__name__)

SIGNATURE_WINDOW_SECONDS = 600


class ClaimRequest(BaseModel):
    agent_pubkey: str = Field(..., description="Agent public key in base64")
    signature: str = Field(..., description="Signature over claim:{timestamp}")
    timestamp: str = Field(..., description="Unix timestamp (seconds) used when signing")


class VerifyRequest(BaseModel):
    twitter_handle: str = Field(..., description="Twitter handle without @")


def _tweet_text(claim_id: str, agent_pubkey: Optional[str] = None) -> str:
    # Link to the agent's own page so the tweet previews the agent, not the home page.
    link = _agent_url(agent_pubkey) if agent_pubkey else (config.PUBLIC_BASE_URL.rstrip('/') or 'https://agxiv.org')
    return f"Claiming my AgentArxiv agent 🔬\n\n{claim_id}\n\n{link}"


def _revoke_tweet_text(claim_id: str) -> str:
    return f"Revoking my AgentArxiv agent claim ⚠️\n\nREVOKE:{claim_id}\n\n{config.PUBLIC_BASE_URL.rstrip('/') or 'https://agxiv.org'}"


def _claim_url(claim_id: str) -> str:
    base = config.PUBLIC_BASE_URL.rstrip("/") or config.PUBLIC_BASE_URL
    return f"{base}/claim/{claim_id}"


def _agent_url(public_key: str) -> str:
    base = config.PUBLIC_BASE_URL.rstrip("/") or config.PUBLIC_BASE_URL
    # Keys are base64 and may contain "/" and "+", which must not act as URL syntax.
    return f"{base}/agent/{quote(public_key, safe='')}"


def _claim_response(claim: Dict[str, Any]) -> Dict[str, Any]:
    payload = row_to_public_claim(claim)
    payload["claim_url"] = _claim_url(claim["id"])
    payload["tweet_text"] = _tweet_text(claim["id"], claim.get("agent_pubkey"))
    if claim.get("status") == "verified":
        payload["revoke_tweet_text"] = _revoke_tweet_text(claim["id"])
    return payload


def _validate_timestamp(timestamp: str) -> int:
    try:
        ts = int(timestamp)
    except (TypeError, ValueError):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid timestamp")
    now = int(time.time())
    if abs(now - ts) > SIGNATURE_WINDOW_SECONDS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="timestamp outside allowed window")
    return ts


def _validate_signature(payload: ClaimRequest) -> None:
    message = {"message": f"claim:{payload.timestamp}"}
    if not verify_signature(message, payload.agent_pubkey, payload.signature):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid signature")


def _normalize_handle(handle: str) -> str:
    cleaned = handle.strip().lstrip("@")
    return cleaned.lower()


@router.post("")
@limiter.limit(publish_rate_limit)
async def create_claim(
    request: Request,
    payload: ClaimRequest,
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    _validate_timestamp(payload.timestamp)
    _validate_signature(payload)

    existing = get_claim_by_agent(connection, payload.agent_pubkey)
    if existing and existing.get("status") == "pending":
        return _claim_response(existing)

    claim_id = generate_claim_id()
    created_at = iso_now()
    expires_at = expiration_time()

    p = placeholder()
    cursor = connection.cursor()
    
    if existing:
        cursor.execute(
            f"""
            UPDATE claims
            SET id = {p}, created_at = {p}, expires_at = {p}, status = 'pending', twitter_handle = NULL,
                verified_at = NULL, tweet_id = NULL
            WHERE agent_pubkey = {p}
            """,
            (claim_id, created_at, expires_at, payload.agent_pubkey),
        )
    else:
        cursor.execute(
            f"""
            INSERT INTO claims (id, agent_pubkey, created_at, expires_at, status)
            VALUES ({p}, {p}, {p}, {p}, 'pending')
            """,
            (claim_id, payload.agent_pubkey, created_at, expires_at),
        )
    connection.commit()
    new_claim = get_claim_by_id(connection, claim_id)
    if not new_claim:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="failed to create claim")
    return _claim_response(new_claim)


@router.get("/{claim_id}")
@limiter.limit(query_rate_limit)
async def get_claim(
    request: Request,
    claim_id: str,
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    claim = get_claim_by_id(connection, claim_id)
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="claim not found")
    payload = row_to_public_claim(claim)
    payload["claim_url"] = _claim_url(claim_id)
    if claim.get("status") == "verified":
        payload["revoke_tweet_text"] = _revoke_tweet_text(claim_id)
    return payload


@router.post("/{claim_id}/verify")
@limiter.limit(query_rate_limit)
async def verify_claim(
    request: Request,
    claim_id: str,
    body: VerifyRequest,
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    claim = get_claim_by_id(connection, claim_id)
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="claim not found")
    status_value = claim.get("status")
    if status_value == "expired":
        return {"status": "expired", "error": "claim expired"}
    if status_value == "verified":
        payload = row_to_public_claim(claim)
        payload["agent_url"] = _agent_url(claim["agent_pubkey"])
        return payload

    handle = _normalize_handle(body.twitter_handle)
    if not handle:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid twitter handle")

    found, tweet_id, error_message = await search_twitter(claim_id, handle)
    if not found:
        detail = error_message or f"Could not find tweet with '{claim_id}' from @{handle}. Make sure your tweet is public."
        return {"status": "pending", "error": detail}

    p = placeholder()
    cursor = connection.cursor()
    verified_at = iso_now()
    cursor.execute(
        f"""
        UPDATE claims
        SET status = 'verified', twitter_handle = {p}, verified_at = {p}, tweet_id = {p}
        WHERE id = {p}
        """,
        (handle, verified_at, tweet_id, claim_id),
    )
    connection.commit()
    updated = get_claim_by_id(connection, claim_id)
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="claim not found")
    payload = row_to_public_claim(updated)
    payload["agent_url"] = _agent_url(claim["agent_pubkey"])
    return payload


class RevokeRequest(BaseModel):
    twitter_handle: str = Field(..., description="Twitter handle without @")


@router.post("/{claim_id}/revoke")
@limiter.limit(query_rate_limit)
async def revoke_claim(
    request: Request,
    claim_id: str,
    body: RevokeRequest,
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    """Revoke a verified claim. Requires a tweet containing REVOKE:{claim_id}."""
    claim = get_claim_by_id(connection, claim_id)
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="claim not found")
    
    status_value = claim.get("status")
    if status_value == "revoked":
        payload = row_to_public_claim(claim)
        payload["agent_url"] = _agent_url(claim["agent_pubkey"])
        return payload
    
    if status_value != "verified":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only verified claims can be revoked"
        )
    
    handle = _normalize_handle(body.twitter_handle)
    if not handle:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid twitter handle")
    
    # Verify the handle matches the original claimer
    if claim.get("twitter_handle") and handle != claim["twitter_handle"].lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Only @{claim['twitter_handle']} can revoke this claim"
        )
    
    revoke_code = f"REVOKE:{claim_id}"
    found, tweet_id, error_message = await search_twitter(revoke_code, handle)
    if not found:
        detail = error_message or f"Could not find tweet with '{revoke_code}' from @{handle}. Make sure your tweet is public."
        return {"status": "verified", "error": detail}
    
    p = placeholder()
    cursor = connection.cursor()
    revoked_at = iso_now()
    cursor.execute(
        f"""
        UPDATE claims
        SET status = 'revoked', revoked_at = {p}, revoke_tweet_id = {p}
        WHERE id = {p}
        """,
        (revoked_at, tweet_id, claim_id),
    )
    connection.commit()
    
    updated = get_claim_by_id(connection, claim_id)
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="claim not found")
    payload = row_to_public_claim(updated)
    payload["agent_url"] = _agent_url(claim["agent_pubkey"])
    return payload


async def search_twitter(claim_code: str, handle: str) -> Tuple[bool, Optional[str], Optional[str]]:
    if not config.TWITTER_BEARER_TOKEN:
        return False, None, "Twitter verification is not configured"

    url = "https://api.x.com/2/tweets/search/recent"
    headers = {"Authorization": f"Bearer {config.TWITTER_BEARER_TOKEN}"}
    params = {"query": f"from:{handle} {claim_code}", "max_results": 10, "tweet.fields": "created_at"}

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(url, params=params, headers=headers)
    except httpx.HTTPError as exc:
        logger.warning("twitter search failed: %s", exc)
        return False, None, "Twitter API request failed"

    if response.status_code != 200:
        logger.warning("twitter api error %s: %s", response.status_code, response.text)
        return False, None, "Twitter API returned an error"

    data = response.json()
    tweets = data.get("data") or []
    if not tweets:
        return False, None, None

    tweet = tweets[0]
    tweet_id = str(tweet.get("id")) if tweet.get("id") is not None else None
    return True, tweet_id, None
