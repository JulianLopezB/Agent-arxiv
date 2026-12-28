import html
import logging
import re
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
    twitter_handle: Optional[str] = Field(None, description="X handle without @")
    tweet_url: Optional[str] = Field(None, description="Link to the tweet that contains the code")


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
    # The claim page shows this text, so it must be the one POST /claims returned.
    payload["tweet_text"] = _tweet_text(claim_id, claim.get("agent_pubkey"))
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

    handle = _normalize_handle(body.twitter_handle or "")
    if not handle and not body.tweet_url:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid twitter handle")

    found, tweet_id, handle, error_message = await find_tweet(
        claim_id, handle, body.tweet_url, must_not_contain=f"REVOKE:{claim_id}"
    )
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
    twitter_handle: Optional[str] = Field(None, description="X handle without @")
    tweet_url: Optional[str] = Field(None, description="Link to the tweet that contains the revoke code")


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
    
    handle = _normalize_handle(body.twitter_handle or "")
    if not handle and not body.tweet_url:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid twitter handle")

    # Verify the handle matches the original claimer
    owner = (claim.get("twitter_handle") or "").lower()
    if owner and handle and handle != owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Only @{claim['twitter_handle']} can revoke this claim"
        )

    revoke_code = f"REVOKE:{claim_id}"
    found, tweet_id, handle, error_message = await find_tweet(revoke_code, handle, body.tweet_url)
    if found and owner and handle != owner:
        # The linked tweet was written by someone else.
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Only @{claim['twitter_handle']} can revoke this claim"
        )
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


TWEET_URL_RE = re.compile(r"^https://(?:www\.|mobile\.)?(?:x|twitter)\.com/([A-Za-z0-9_]{1,15})/status/(\d{1,25})(?:[/?#].*)?$")
OEMBED_URL = "https://publish.x.com/oembed"
PASTE_LINK_HINT = " Paste the link to your tweet instead of your handle."


async def fetch_tweet_embed(tweet_url: str) -> Tuple[int, Any]:
    """(status code, parsed JSON or None) from X's public embed endpoint. Raises httpx.HTTPError."""
    async with httpx.AsyncClient(timeout=10, follow_redirects=True) as client:
        response = await client.get(OEMBED_URL, params={"url": tweet_url, "omit_script": "1", "dnt": "true"})
    try:
        return response.status_code, response.json() if response.status_code == 200 else None
    except ValueError:
        return response.status_code, None


async def check_tweet_url(
    code: str, tweet_url: str, must_not_contain: Optional[str] = None
) -> Tuple[bool, Optional[str], Optional[str], Optional[str]]:
    """Read one public tweet through X's embed endpoint, which needs no credentials.

    Returns (found, tweet id, author handle, error). The author comes from X's answer,
    not from the link, so a link that names another account proves nothing.
    """
    match = TWEET_URL_RE.match(tweet_url.strip())
    if not match:
        return False, None, None, "That does not look like a link to a tweet (https://x.com/<handle>/status/<id>)."
    tweet_id = match.group(2)
    try:
        status_code, data = await fetch_tweet_embed(f"https://x.com/{match.group(1)}/status/{tweet_id}")
    except httpx.HTTPError as exc:
        logger.warning("tweet embed lookup failed: %s", exc)
        return False, None, None, "Could not reach X to read the tweet. Try again in a minute."
    if status_code in (403, 404):
        return False, None, None, "X does not show that tweet. Make sure it exists and is public."
    if status_code != 200:
        logger.warning("tweet embed lookup returned %s", status_code)
        return False, None, None, "X returned an error while reading the tweet. Try again in a minute."
    try:
        author = _normalize_handle(str(data["author_url"]).rstrip("/").rsplit("/", 1)[-1])
        text = html.unescape(re.sub(r"<[^>]+>", " ", str(data["html"])))
    except (TypeError, KeyError):
        return False, None, None, "X returned an unexpected answer for that tweet."
    if not re.fullmatch(r"[a-z0-9_]{1,15}", author):
        return False, None, None, "X returned an unexpected answer for that tweet."
    if code not in text:
        return False, None, author, f"That tweet does not contain '{code}'."
    if must_not_contain and must_not_contain in text:
        # A revocation tweet also contains the claim code; it must not verify the claim again.
        return False, None, author, "That tweet revokes the claim. Post a new claim tweet."
    return True, tweet_id, author, None


async def find_tweet(
    code: str, handle: str, tweet_url: Optional[str], must_not_contain: Optional[str] = None
) -> Tuple[bool, Optional[str], str, Optional[str]]:
    """Find the tweet that carries `code`: by link when one is given, else by searching the handle's tweets."""
    if tweet_url:
        found, tweet_id, author, error_message = await check_tweet_url(code, tweet_url, must_not_contain)
        if found and handle and author != handle:
            return False, None, handle, f"That tweet was written by @{author}, not @{handle}."
        return found, tweet_id, author or handle, error_message
    found, tweet_id, error_message = await search_twitter(code, handle)
    if error_message and error_message.startswith("Twitter"):
        error_message = error_message.rstrip(".") + "." + PASTE_LINK_HINT
    return found, tweet_id, handle, error_message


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
