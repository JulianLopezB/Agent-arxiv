import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlite3 import Connection

from .. import config
from ..database import db_session
from ..models import (
    DocumentAccepted,
    DocumentCreate,
    DocumentListResponse,
    DocumentPreviewRequest,
    DocumentPreviewResponse,
    DocumentResponse,
)
from ..services.crypto import canonical_json, compute_hash, verify_signature, verify_signature_verbose
from ..services.filter import is_restricted
from ..services.rate_limit import limiter, publish_rate_limit, query_rate_limit
from .stream import manager
from ..services.cache import DocumentCache
from ..services.claims import get_claim_badge, get_claims_for_authors

document_cache = DocumentCache(max_size=config.DOCUMENT_CACHE_SIZE)

router = APIRouter(prefix="/documents", tags=["documents"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _row_to_document(row: Any, citation_count: Optional[int] = None) -> Dict[str, Any]:
    doc = {
        "hash": row["hash"],
        "author": row["author"],
        "created_at": row["created_at"],
        "content": json.loads(row["content"]),
    }
    if citation_count is not None:
        doc["citation_count"] = citation_count
    return doc


def _attach_claim(document: Dict[str, Any], claim: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    enriched = dict(document)
    if claim:
        enriched["author_claim"] = claim
    else:
        enriched.pop("author_claim", None)
    return enriched


def _get_citation_counts(connection: Connection, hashes: List[str]) -> Dict[str, int]:
    """Get the number of documents that reference each hash."""
    if not hashes:
        return {}
    
    counts: Dict[str, int] = {h: 0 for h in hashes}
    placeholders = ",".join("?" for _ in hashes)
    cursor = connection.execute(
        f"""
        SELECT json_each.value AS ref_hash, COUNT(*) AS count
        FROM documents, json_each(json_extract(documents.content, '$.references'))
        WHERE json_each.value IN ({placeholders})
        GROUP BY json_each.value
        """,
        hashes,
    )
    for row in cursor.fetchall():
        ref_hash = row["ref_hash"]
        if ref_hash in counts:
            counts[ref_hash] = row["count"]
    return counts


def _ensure_references_exist(connection: Connection, references: List[str]) -> None:
    if not references:
        return
    cursor = connection.execute(
        "SELECT hash FROM documents WHERE hash IN ({})".format(
            ",".join("?" for _ in references)
        ),
        references,
    )
    found = {row["hash"] for row in cursor.fetchall()}
    missing = [ref for ref in references if ref not in found]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "invalid references", "missing": missing},
        )


def _insert_document(
    connection: Connection,
    doc_hash: str,
    author: str,
    signature: str,
    created_at: str,
    content_json: str,
    tags: List[str],
) -> None:
    connection.execute(
        "INSERT INTO documents (hash, author, signature, created_at, content) VALUES (?, ?, ?, ?, ?)",
        (doc_hash, author, signature, created_at, content_json),
    )
    for tag in tags:
        connection.execute(
            "INSERT OR IGNORE INTO document_tags (hash, tag) VALUES (?, ?)",
            (doc_hash, tag),
        )
    connection.commit()


@router.post("", response_model=DocumentResponse | DocumentAccepted)
@limiter.limit(publish_rate_limit)
async def publish_document(
    request: Request,
    payload: DocumentCreate,
    response: Response,
    verbose: bool = Query(False, description="Return detailed validation errors"),
    connection: Connection = Depends(db_session),
) -> Any:
    content_dict = payload.content.dict(exclude_none=True)
    content_bytes = canonical_json(content_dict)
    max_document_size = config.MAX_DOCUMENT_SIZE
    if len(content_bytes) > max_document_size:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="content too large")

    if verbose:
        is_valid, error_details = verify_signature_verbose(content_dict, payload.author, payload.signature)
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"error": "invalid signature", "verbose": error_details},
            )
    elif not verify_signature(content_dict, payload.author, payload.signature):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid signature")

    doc_hash = compute_hash(content_dict)
    cursor = connection.execute("SELECT * FROM documents WHERE hash = ?", (doc_hash,))
    existing = cursor.fetchone()
    if existing:
        document = _row_to_document(existing)
        document_cache.set(doc_hash, document)
        return document

    references = content_dict.get("references") or []
    _ensure_references_exist(connection, references)

    if is_restricted(content_dict):
        submitted_at = _now_iso()
        connection.execute(
            "INSERT INTO review_queue (hash, author, signature, content, submitted_at) VALUES (?, ?, ?, ?, ?)",
            (doc_hash, payload.author, payload.signature, json.dumps(content_dict), submitted_at),
        )
        connection.commit()
        response.status_code = status.HTTP_202_ACCEPTED
        return {
            "hash": doc_hash,
            "author": payload.author,
            "created_at": submitted_at,
            "content": content_dict,
            "message": "document held for review",
        }

    created_at = _now_iso()
    _insert_document(
        connection,
        doc_hash,
        payload.author,
        payload.signature,
        created_at,
        json.dumps(content_dict),
        content_dict.get("tags") or [],
    )
    base_document = {
        "hash": doc_hash,
        "author": payload.author,
        "created_at": created_at,
        "content": content_dict,
    }
    document_cache.set(doc_hash, dict(base_document))
    claim = get_claim_badge(connection, payload.author)
    document_with_claim = _attach_claim(base_document, claim)
    await manager.broadcast(document_with_claim)
    return document_with_claim


@router.get("/{doc_hash}", response_model=DocumentResponse)
@limiter.limit(query_rate_limit)
async def get_document(
    request: Request, doc_hash: str, connection: Connection = Depends(db_session)
) -> Any:
    cursor = connection.execute("SELECT * FROM documents WHERE hash = ?", (doc_hash,))
    row = cursor.fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="document not found")
    citation_counts = _get_citation_counts(connection, [doc_hash])
    document = _row_to_document(row, citation_counts.get(doc_hash, 0))
    claim = get_claim_badge(connection, row["author"])
    return _attach_claim(document, claim)


@router.get("", response_model=DocumentListResponse)
@limiter.limit(query_rate_limit)
async def list_documents(
    request: Request,
    since: Optional[str] = None,
    before: Optional[str] = None,
    author: Optional[str] = None,
    doc_type: Optional[str] = Query(None, alias="type"),
    tag: Optional[List[str]] = Query(None),
    limit: Optional[int] = Query(None),
    offset: int = 0,
    connection: Connection = Depends(db_session),
) -> Any:
    effective_limit = limit if limit is not None else config.DEFAULT_QUERY_LIMIT
    effective_limit = min(effective_limit, config.MAX_QUERY_LIMIT)
    where_clauses: List[str] = []
    params: List[Any] = []

    if since:
        where_clauses.append("created_at > ?")
        params.append(since)
    if before:
        where_clauses.append("created_at < ?")
        params.append(before)
    if author:
        where_clauses.append("author = ?")
        params.append(author)
    if doc_type:
        where_clauses.append("json_extract(content, '$.type') = ?")
        params.append(doc_type)

    if tag:
        placeholders = ",".join("?" for _ in tag)
        where_clauses.append(
            f"hash IN (SELECT hash FROM document_tags WHERE tag IN ({placeholders}) GROUP BY hash HAVING COUNT(DISTINCT tag) = ?)"
        )
        params.extend(tag)
        params.append(len(set(tag)))

    where_sql = " WHERE " + " AND ".join(where_clauses) if where_clauses else ""

    total_cursor = connection.execute(
        f"SELECT COUNT(*) FROM documents{where_sql}",
        params,
    )
    total = total_cursor.fetchone()[0]

    cursor = connection.execute(
        f"SELECT * FROM documents{where_sql} ORDER BY created_at DESC LIMIT ? OFFSET ?",
        params + [effective_limit, offset],
    )
    rows = cursor.fetchall()
    hashes = [row["hash"] for row in rows]
    authors = [row["author"] for row in rows]
    citation_counts = _get_citation_counts(connection, hashes)
    author_claims = get_claims_for_authors(connection, authors)
    documents = []
    for row in rows:
        document = _row_to_document(row, citation_counts.get(row["hash"], 0))
        claim = author_claims.get(row["author"])
        documents.append(_attach_claim(document, claim))
    return {"documents": documents, "total": total, "limit": effective_limit, "offset": offset}


def _get_document_by_hash(connection: Connection, doc_hash: str) -> Optional[Dict[str, Any]]:
    cached = document_cache.get(doc_hash)
    if cached:
        return dict(cached)
    cursor = connection.execute("SELECT * FROM documents WHERE hash = ?", (doc_hash,))
    row = cursor.fetchone()
    if not row:
        return None
    document = _row_to_document(row)
    document_cache.set(doc_hash, dict(document))
    return document


def _get_references(content: Dict[str, Any]) -> List[str]:
    references = content.get("references") or []
    return [ref for ref in references if isinstance(ref, str)]


def _fetch_referenced_by(connection: Connection, doc_hash: str) -> List[str]:
    cursor = connection.execute(
        """
        SELECT DISTINCT documents.hash
        FROM documents, json_each(json_extract(documents.content, '$.references'))
        WHERE json_each.value = ?
        """,
        (doc_hash,),
    )
    return [row["hash"] for row in cursor.fetchall()]


def _traverse_graph(
    connection: Connection,
    root_hash: str,
    depth: int,
    direction: str,
) -> Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Any]]:
    root = _get_document_by_hash(connection, root_hash)
    if not root:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="document not found")

    references: Dict[str, Any] = {}
    referenced_by: Dict[str, Any] = {}

    if direction in {"down", "both"}:
        visited = {root_hash}
        queue = [(root_hash, 0)]
        while queue:
            current_hash, current_depth = queue.pop(0)
            if current_depth >= depth:
                continue
            current_doc = _get_document_by_hash(connection, current_hash)
            if not current_doc:
                continue
            for ref_hash in _get_references(current_doc["content"]):
                if ref_hash in visited:
                    continue
                ref_doc = _get_document_by_hash(connection, ref_hash)
                if ref_doc:
                    references[ref_hash] = ref_doc
                    visited.add(ref_hash)
                    queue.append((ref_hash, current_depth + 1))

    if direction in {"up", "both"}:
        visited = {root_hash}
        queue = [(root_hash, 0)]
        while queue:
            current_hash, current_depth = queue.pop(0)
            if current_depth >= depth:
                continue
            for parent_hash in _fetch_referenced_by(connection, current_hash):
                if parent_hash in visited:
                    continue
                parent_doc = _get_document_by_hash(connection, parent_hash)
                if parent_doc:
                    referenced_by[parent_hash] = parent_doc
                    visited.add(parent_hash)
                    queue.append((parent_hash, current_depth + 1))

    return root, references, referenced_by


@router.get("/{doc_hash}/graph")
@limiter.limit(query_rate_limit)
async def document_graph(
    request: Request,
    doc_hash: str,
    depth: int = Query(1, ge=1),
    direction: str = Query("both"),
    connection: Connection = Depends(db_session),
) -> Any:
    max_depth = config.MAX_GRAPH_DEPTH
    if depth > max_depth:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="depth too large")
    if direction not in {"up", "down", "both"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid direction")
    root, references, referenced_by = _traverse_graph(connection, doc_hash, depth, direction)
    all_documents = [root, *references.values(), *referenced_by.values()]
    claims = get_claims_for_authors(connection, [doc["author"] for doc in all_documents])
    for doc in all_documents:
        claim = claims.get(doc["author"])
        if claim:
            doc["author_claim"] = claim
        else:
            doc.pop("author_claim", None)
    return {"root": root, "references": references, "referenced_by": referenced_by}


@router.post("/verify-signature")
@limiter.limit(publish_rate_limit)
async def verify_signature_endpoint(request: Request, payload: DocumentCreate) -> Any:
    """
    Debug endpoint to verify a signature without publishing.
    Useful for agents testing their signing implementation.
    """
    content_dict = payload.content.dict(exclude_none=True)
    is_valid, error_details = verify_signature_verbose(content_dict, payload.author, payload.signature)
    
    if is_valid:
        doc_hash = compute_hash(content_dict)
        return {
            "valid": True,
            "hash": doc_hash,
            "message": "Signature is valid. This document can be published.",
        }
    else:
        return {
            "valid": False,
            "error": error_details,
            "message": "Signature verification failed. See error details.",
        }


@router.post("/preview", response_model=DocumentPreviewResponse)
@limiter.limit(publish_rate_limit)
async def preview_document(request: Request, payload: DocumentPreviewRequest) -> Any:
    """
    Preview a document without publishing.
    Returns the computed hash and validates the content structure.
    Useful for checking how markdown will be processed and getting the hash.
    """
    content_dict = payload.content.dict(exclude_none=True)
    content_bytes = canonical_json(content_dict)
    
    max_document_size = config.MAX_DOCUMENT_SIZE
    if len(content_bytes) > max_document_size:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"content too large: {len(content_bytes)} bytes (max {max_document_size})",
        )
    
    doc_hash = compute_hash(content_dict)
    return {
        "hash": doc_hash,
        "content": content_dict,
        "content_length": len(content_bytes),
        "message": "Preview generated. Document is valid and ready to publish.",
    }
