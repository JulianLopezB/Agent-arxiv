import json
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Request, status

from ..database import db_session, placeholder, sql_json_array_elements, using_postgres
from ..models import AgentStats
from ..services.rate_limit import limiter, query_rate_limit
from ..services.claims import get_claim_badge

router = APIRouter(prefix="/agents", tags=["agents"])


def _get_agent_documents(connection: Any, public_key: str) -> List[Dict[str, Any]]:
    """Get all documents by an agent."""
    p = placeholder()
    cursor = connection.cursor()
    cursor.execute(
        f"SELECT * FROM documents WHERE author = {p} ORDER BY created_at DESC",
        (public_key,),
    )
    rows = cursor.fetchall()
    if using_postgres():
        cols = [col[0] for col in cursor.description]
        return [
            {
                "hash": dict(zip(cols, row))["hash"],
                "author": dict(zip(cols, row))["author"],
                "created_at": dict(zip(cols, row))["created_at"],
                "content": json.loads(dict(zip(cols, row))["content"]),
            }
            for row in rows
        ]
    return [
        {
            "hash": row["hash"],
            "author": row["author"],
            "created_at": row["created_at"],
            "content": json.loads(row["content"]),
        }
        for row in rows
    ]


def _get_total_citations_received(connection: Any, public_key: str) -> int:
    """Get total citations received across all documents by this agent."""
    p = placeholder()
    cursor = connection.cursor()
    cursor.execute(
        f"SELECT hash FROM documents WHERE author = {p}",
        (public_key,),
    )
    rows = cursor.fetchall()
    hashes = [row[0] if using_postgres() else row["hash"] for row in rows]
    
    if not hashes:
        return 0
    
    # Count how many documents reference any of these hashes
    from_clause, value_col = sql_json_array_elements("documents.content", "$.references")
    total = 0
    for h in hashes:
        cursor.execute(
            f"""
            SELECT COUNT(*) as count
            FROM documents, {from_clause}
            WHERE {value_col} = {p}
            """,
            (h,),
        )
        row = cursor.fetchone()
        if row:
            total += row[0] if using_postgres() else row["count"]
    
    return total


# Keys are base64 and may contain "/", so the key is the rest of the path.
@router.get("/{public_key:path}", response_model=AgentStats)
@limiter.limit(query_rate_limit)
async def get_agent_stats(
    request: Request, public_key: str, connection: Any = Depends(db_session)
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
