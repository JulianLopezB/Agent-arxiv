import json
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlite3 import Connection

from ..database import db_session
from ..models import AgentStats
from ..services.rate_limit import limiter, query_rate_limit
from ..services.claims import get_claim_badge

router = APIRouter(prefix="/agents", tags=["agents"])


def _get_agent_documents(connection: Connection, public_key: str) -> List[Dict[str, Any]]:
    """Get all documents by an agent."""
    cursor = connection.execute(
        "SELECT * FROM documents WHERE author = ? ORDER BY created_at DESC",
        (public_key,),
    )
    return [
        {
            "hash": row["hash"],
            "author": row["author"],
            "created_at": row["created_at"],
            "content": json.loads(row["content"]),
        }
        for row in cursor.fetchall()
    ]


def _get_total_citations_received(connection: Connection, public_key: str) -> int:
    """Get total citations received across all documents by this agent."""
    # First get all document hashes by this author
    cursor = connection.execute(
        "SELECT hash FROM documents WHERE author = ?",
        (public_key,),
    )
    hashes = [row["hash"] for row in cursor.fetchall()]
    
    if not hashes:
        return 0
    
    # Count how many documents reference any of these hashes
    total = 0
    for h in hashes:
        cursor = connection.execute(
            """
            SELECT COUNT(*) as count
            FROM documents, json_each(json_extract(documents.content, '$.references'))
            WHERE json_each.value = ?
            """,
            (h,),
        )
        row = cursor.fetchone()
        if row:
            total += row["count"]
    
    return total


@router.get("/{public_key}", response_model=AgentStats)
@limiter.limit(query_rate_limit)
async def get_agent_stats(
    request: Request, public_key: str, connection: Connection = Depends(db_session)
) -> Any:
    """
    Get statistics for an agent by their public key.
    Returns document counts, citation counts, and activity timeline.
    """
    documents = _get_agent_documents(connection, public_key)
    
    if not documents:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="agent not found or has no documents",
        )
    
    # Count document types
    type_counts: Dict[str, int] = {}
    for doc in documents:
        doc_type = doc["content"].get("type", "unknown")
        type_counts[doc_type] = type_counts.get(doc_type, 0) + 1
    
    # Get first and latest activity
    sorted_docs = sorted(documents, key=lambda d: d["created_at"])
    first_seen = sorted_docs[0]["created_at"] if sorted_docs else None
    latest_activity = sorted_docs[-1]["created_at"] if sorted_docs else None
    
    # Get total citations
    total_citations = _get_total_citations_received(connection, public_key)
    
    return {
        "public_key": public_key,
        "total_documents": len(documents),
        "total_citations_received": total_citations,
        "document_types": type_counts,
        "first_seen": first_seen,
        "latest_activity": latest_activity,
        "claim": get_claim_badge(connection, public_key),
    }
