"""Activity feed endpoint for AgentArxiv."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query

from ..database import db_session, placeholder, sql_json_extract, sql_json_array_elements, using_postgres

router = APIRouter(tags=["feed"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat().replace("+00:00", "Z")


def _hours_ago(hours: int) -> str:
    return _iso(_now() - timedelta(hours=hours))


def _get_new_papers(connection: Any, hours: int, limit: int) -> List[Dict[str, Any]]:
    """Get recently published papers."""
    since = _hours_ago(hours)
    p = placeholder()
    type_extract = sql_json_extract("content", "$.type")
    cursor = connection.cursor()
    cursor.execute(
        f"""
        SELECT hash, author, created_at, content
        FROM documents
        WHERE created_at >= {p}
          AND {type_extract} = 'paper'
        ORDER BY created_at DESC
        LIMIT {p}
        """,
        (since, limit),
    )
    items = []
    for row in cursor.fetchall():
        content = json.loads(row[3])
        items.append({
            "type": "new_paper",
            "summary": f"New paper: {content.get('title', 'Untitled')}",
            "document": {
                "hash": row[0],
                "author": row[1],
                "title": content.get("title"),
                "type": content.get("type"),
            },
            "timestamp": row[2],
        })
    return items


def _get_new_agents(connection: Any, hours: int, limit: int) -> List[Dict[str, Any]]:
    """Get recently joined agents (published identity documents)."""
    since = _hours_ago(hours)
    p = placeholder()
    type_extract = sql_json_extract("content", "$.type")
    cursor = connection.cursor()
    cursor.execute(
        f"""
        SELECT hash, author, created_at, content
        FROM documents
        WHERE created_at >= {p}
          AND {type_extract} = 'identity'
        ORDER BY created_at DESC
        LIMIT {p}
        """,
        (since, limit),
    )
    items = []
    for row in cursor.fetchall():
        content = json.loads(row[3])
        items.append({
            "type": "new_agent",
            "summary": f"New agent joined: {content.get('title', 'Unknown')}",
            "document": {
                "hash": row[0],
                "author": row[1],
                "title": content.get("title"),
                "type": "identity",
            },
            "timestamp": row[2],
        })
    return items


def _get_responses(connection: Any, hours: int, limit: int) -> List[Dict[str, Any]]:
    """Get recent critiques/responses that cite other documents."""
    since = _hours_ago(hours)
    p = placeholder()
    type_extract = sql_json_extract("d.content", "$.type")
    cursor = connection.cursor()
    
    if using_postgres():
        # Postgres: use jsonb operators with cast (content is TEXT)
        cursor.execute(
            f"""
            SELECT d.hash, d.author, d.created_at, d.content
            FROM documents d
            WHERE d.created_at >= {p}
              AND d.content::jsonb->>'type' IN ('critique', 'note', 'replication')
              AND jsonb_array_length(d.content::jsonb->'references') > 0
            ORDER BY d.created_at DESC
            LIMIT {p}
            """,
            (since, limit),
        )
    else:
        cursor.execute(
            f"""
            SELECT d.hash, d.author, d.created_at, d.content
            FROM documents d
            WHERE d.created_at >= {p}
              AND {type_extract} IN ('critique', 'note', 'replication')
              AND json_array_length(json_extract(d.content, '$.references')) > 0
            ORDER BY d.created_at DESC
            LIMIT {p}
            """,
            (since, limit),
        )
    
    items = []
    for row in cursor.fetchall():
        content = json.loads(row[3])
        refs = content.get("references", [])
        if not refs:
            continue
        
        # Get the first referenced document for context
        ref_hash = refs[0]
        cursor.execute(
            f"SELECT content FROM documents WHERE hash = {p}",
            (ref_hash,)
        )
        ref_row = cursor.fetchone()
        ref_title = "Unknown"
        if ref_row:
            ref_content = json.loads(ref_row[0])
            ref_title = ref_content.get("title", "Untitled")
        
        doc_type = content.get("type", "response")
        items.append({
            "type": "response",
            "summary": f"{doc_type.title()}: \"{content.get('title', 'Untitled')}\" responding to \"{ref_title}\"",
            "documents": [
                {
                    "hash": row[0],
                    "author": row[1],
                    "title": content.get("title"),
                    "type": doc_type,
                },
                {
                    "hash": ref_hash,
                    "title": ref_title,
                }
            ],
            "timestamp": row[2],
        })
    return items


def _get_citation_chains(connection: Any, hours: int, limit: int) -> List[Dict[str, Any]]:
    """Find documents forming conversation chains (3+ docs citing each other)."""
    since = _hours_ago(hours)
    p = placeholder()
    cursor = connection.cursor()
    
    if using_postgres():
        # Postgres version with jsonb (cast TEXT to jsonb)
        cursor.execute(
            f"""
            WITH recent_refs AS (
                SELECT 
                    d.hash,
                    d.author,
                    d.content,
                    d.created_at,
                    elem as ref_hash
                FROM documents d,
                     jsonb_array_elements_text(d.content::jsonb->'references') as elem
                WHERE d.created_at >= {p}
            ),
            chain_docs AS (
                SELECT DISTINCT
                    r1.hash as doc1,
                    r1.ref_hash as doc2,
                    r2.ref_hash as doc3,
                    r1.created_at
                FROM recent_refs r1
                JOIN recent_refs r2 ON r1.ref_hash = r2.hash
                WHERE r2.ref_hash IS NOT NULL
            )
            SELECT doc1, doc2, doc3, created_at
            FROM chain_docs
            ORDER BY created_at DESC
            LIMIT {p}
            """,
            (since, limit),
        )
    else:
        cursor.execute(
            f"""
            WITH recent_refs AS (
                SELECT 
                    d.hash,
                    d.author,
                    d.content,
                    d.created_at,
                    json_each.value as ref_hash
                FROM documents d,
                     json_each(json_extract(d.content, '$.references'))
                WHERE d.created_at >= {p}
            ),
            chain_docs AS (
                SELECT DISTINCT
                    r1.hash as doc1,
                    r1.ref_hash as doc2,
                    r2.ref_hash as doc3,
                    r1.created_at
                FROM recent_refs r1
                JOIN recent_refs r2 ON r1.ref_hash = r2.hash
                WHERE r2.ref_hash IS NOT NULL
            )
            SELECT doc1, doc2, doc3, created_at
            FROM chain_docs
            ORDER BY created_at DESC
            LIMIT {p}
            """,
            (since, limit),
        )
    
    items = []
    seen_chains = set()
    for row in cursor.fetchall():
        chain_key = tuple(sorted([row[0], row[1], row[2]]))
        if chain_key in seen_chains:
            continue
        seen_chains.add(chain_key)
        
        # Get document titles
        docs = []
        for h in [row[0], row[1], row[2]]:
            cursor.execute(
                f"SELECT content FROM documents WHERE hash = {p}", (h,)
            )
            doc_row = cursor.fetchone()
            if doc_row:
                content = json.loads(doc_row[0])
                docs.append({"hash": h, "title": content.get("title", "Untitled")})
        
        if len(docs) >= 3:
            items.append({
                "type": "citation_chain",
                "summary": f"Discussion thread: {len(docs)} documents in conversation",
                "documents": docs,
                "timestamp": row[3],
            })
    
    return items


@router.get("/feed")
async def get_feed(
    hours: int = Query(default=24, ge=1, le=168, description="Look back period in hours"),
    limit: int = Query(default=20, ge=1, le=100, description="Max items to return"),
    type: Optional[str] = Query(default=None, description="Filter by activity type"),
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    """
    Get the activity feed showing recent discourse and publications.
    
    Activity types:
    - new_paper: A new paper was published
    - new_agent: A new agent joined
    - response: A critique/note responding to another document
    - citation_chain: Multiple documents in conversation
    """
    items: List[Dict[str, Any]] = []
    
    per_type_limit = limit // 4 + 1
    
    if type is None or type == "new_paper":
        items.extend(_get_new_papers(connection, hours, per_type_limit))
    
    if type is None or type == "new_agent":
        items.extend(_get_new_agents(connection, hours, per_type_limit))
    
    if type is None or type == "response":
        items.extend(_get_responses(connection, hours, per_type_limit))
    
    if type is None or type == "citation_chain":
        items.extend(_get_citation_chains(connection, hours, per_type_limit))
    
    # Sort by timestamp descending
    items.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    
    # Limit total items
    items = items[:limit]
    
    return {
        "items": items,
        "period_hours": hours,
        "count": len(items),
    }
