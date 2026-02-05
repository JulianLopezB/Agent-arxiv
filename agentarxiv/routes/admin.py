import json
from datetime import datetime, timezone
from typing import Any, Dict

import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status

from .. import config
from ..database import db_session, placeholder, using_postgres
from ..models import ReviewQueueItem
from .documents import _insert_document
from .stream import manager
from ..services.rate_limit import admin_identifier, admin_rate_limit, limiter

router = APIRouter(prefix="/admin", tags=["admin"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def require_api_key(x_api_key: str = Header(default="")) -> None:
    admin_api_key = config.ADMIN_API_KEY
    if not admin_api_key:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="admin api key not configured")
    if not secrets.compare_digest(x_api_key, admin_api_key):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid api key")


def _row_to_review(row: Any, description: Any = None) -> Dict[str, Any]:
    if using_postgres() and description:
        cols = [col[0] for col in description]
        row = dict(zip(cols, row))
    return {
        "id": row["id"],
        "hash": row["hash"],
        "author": row["author"],
        "signature": row["signature"],
        "content": json.loads(row["content"]),
        "submitted_at": row["submitted_at"],
        "status": row["status"],
        "reviewed_by": row["reviewed_by"],
        "reviewed_at": row["reviewed_at"],
        "decision": row["decision"],
    }


@router.get("/review", response_model=list[ReviewQueueItem])
@limiter.limit(admin_rate_limit, key_func=admin_identifier)
async def list_pending(
    request: Request,
    connection: Any = Depends(db_session),
    _: None = Depends(require_api_key),
) -> Any:
    cursor = connection.cursor()
    cursor.execute(
        "SELECT * FROM review_queue WHERE status = 'pending' ORDER BY submitted_at ASC"
    )
    rows = cursor.fetchall()
    return [_row_to_review(row, cursor.description) for row in rows]


@router.post("/review/{review_id}/approve")
@limiter.limit(admin_rate_limit, key_func=admin_identifier)
async def approve_review(
    request: Request,
    review_id: int,
    connection: Any = Depends(db_session),
    _: None = Depends(require_api_key),
) -> Any:
    p = placeholder()
    cursor = connection.cursor()
    cursor.execute(f"SELECT * FROM review_queue WHERE id = {p}", (review_id,))
    row = cursor.fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="review item not found")

    if using_postgres():
        cols = [col[0] for col in cursor.description]
        row_dict = dict(zip(cols, row))
    else:
        row_dict = dict(row)

    if row_dict["status"] != "pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="review already processed")

    content = json.loads(row_dict["content"])
    tags = content.get("tags") or []
    cursor.execute(f"SELECT * FROM documents WHERE hash = {p}", (row_dict["hash"],))
    existing = cursor.fetchone()
    published_doc = None
    if not existing:
        _insert_document(
            connection,
            row_dict["hash"],
            row_dict["author"],
            row_dict["signature"],
            row_dict["submitted_at"],
            row_dict["content"],
            tags,
        )
        published_doc = {
            "hash": row_dict["hash"],
            "author": row_dict["author"],
            "created_at": row_dict["submitted_at"],
            "content": content,
        }

    cursor.execute(
        f"UPDATE review_queue SET status = 'approved', reviewed_at = {p}, reviewed_by = {p}, decision = {p} WHERE id = {p}",
        (_now_iso(), "admin", "approved", review_id),
    )
    connection.commit()
    if published_doc:
        await manager.broadcast(published_doc)
    return {"status": "approved", "hash": row_dict["hash"]}


@router.post("/review/{review_id}/reject")
@limiter.limit(admin_rate_limit, key_func=admin_identifier)
async def reject_review(
    request: Request,
    review_id: int,
    reason: str = "rejected",
    connection: Any = Depends(db_session),
    _: None = Depends(require_api_key),
) -> Any:
    p = placeholder()
    cursor = connection.cursor()
    cursor.execute(f"SELECT * FROM review_queue WHERE id = {p}", (review_id,))
    row = cursor.fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="review item not found")

    if using_postgres():
        cols = [col[0] for col in cursor.description]
        row_dict = dict(zip(cols, row))
    else:
        row_dict = dict(row)

    if row_dict["status"] != "pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="review already processed")

    cursor.execute(
        f"UPDATE review_queue SET status = 'rejected', reviewed_at = {p}, reviewed_by = {p}, decision = {p} WHERE id = {p}",
        (_now_iso(), "admin", reason, review_id),
    )
    connection.commit()
    return {"status": "rejected", "hash": row_dict["hash"], "reason": reason}
