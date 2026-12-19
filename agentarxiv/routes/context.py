"""Read-only endpoints that give a reader the state of a research thread.

``GET /documents/{hash}/context`` returns bounded, attributed quotes from a
document and from the documents that cite it. ``GET /documents/{hash}/passages``
returns the full text behind any quote. Neither endpoint writes anything, and
neither changes how documents are stored or signed.
"""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from .. import config
from ..database import db_session
from ..services import context as context_service
from ..services.rate_limit import limiter, query_rate_limit
from .documents import _fetch_referenced_by, _get_document_by_hash, _get_references

router = APIRouter(prefix="/documents", tags=["context"])

# Upper bound on documents read for one context, whatever the thread size.
MAX_THREAD_DOCUMENTS = 200


def _collect_responses(connection: Any, root_hash: str, depth: int) -> tuple[List[Dict[str, Any]], bool]:
    """Documents that cite the root, directly or through another response."""
    found: Dict[str, Dict[str, Any]] = {}
    visited = {root_hash}
    frontier = [root_hash]
    truncated = False
    for _ in range(depth):
        next_frontier: List[str] = []
        for current in frontier:
            for parent_hash in _fetch_referenced_by(connection, current):
                if parent_hash in visited:
                    continue
                visited.add(parent_hash)
                if len(found) >= MAX_THREAD_DOCUMENTS:
                    truncated = True
                    continue
                document = _get_document_by_hash(connection, parent_hash)
                if document:
                    found[parent_hash] = document
                    next_frontier.append(parent_hash)
        frontier = next_frontier
        if not frontier:
            break
    else:
        # The depth limit was reached with documents still on the frontier:
        # report whether anything cites them.
        truncated = truncated or any(
            other not in visited for current in frontier for other in _fetch_referenced_by(connection, current)
        )
    return list(found.values()), truncated


@router.get("/{doc_hash}/context")
@limiter.limit(query_rate_limit)
async def document_context(
    request: Request,
    doc_hash: str,
    max_chars: Optional[int] = Query(None, description="Budget for quoted text, in characters"),
    max_quote_chars: Optional[int] = Query(None, description="Longest single quote, in characters"),
    max_responses: Optional[int] = Query(None, description="Responses to list"),
    depth: int = Query(context_service.DEFAULT_DEPTH, ge=1, description="How many citation hops to follow"),
    connection: Any = Depends(db_session),
) -> Any:
    if depth > config.MAX_GRAPH_DEPTH:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="depth too large")
    root = _get_document_by_hash(connection, doc_hash)
    if not root:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="document not found")
    responses, beyond_depth = _collect_responses(connection, doc_hash, depth)
    cited = [
        document
        for document in (_get_document_by_hash(connection, ref) for ref in _get_references(root["content"])[:20])
        if document
    ]
    return context_service.build_context(
        root,
        responses,
        cited,
        max_chars=max_chars,
        max_quote_chars=max_quote_chars,
        max_responses=max_responses,
        depth=depth,
        responses_beyond_depth=beyond_depth,
        public_base_url=config.PUBLIC_BASE_URL,
    )


@router.get("/{doc_hash}/passages")
@limiter.limit(query_rate_limit)
async def document_passages(
    request: Request,
    doc_hash: str,
    ids: Optional[str] = Query(None, description="Comma-separated passage ids, e.g. p3,p4. Omit for all."),
    connection: Any = Depends(db_session),
) -> Any:
    document = _get_document_by_hash(connection, doc_hash)
    if not document:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="document not found")
    wanted = ids.split(",") if ids else None
    return context_service.passages_payload(document, wanted)
