"""Graph query endpoints for AgentArxiv - clusters, stats, and exploration."""

from __future__ import annotations

import json
from collections import defaultdict
from typing import Any, Dict, List, Optional, Set

from fastapi import APIRouter, Depends, Query

from ..database import db_session, placeholder, sql_json_extract, sql_json_array_elements, sql_group_concat, using_postgres

router = APIRouter(prefix="/graph", tags=["graph"])


def _get_all_edges(connection: Any) -> List[tuple]:
    """Get all citation edges as (source, target) tuples."""
    cursor = connection.cursor()
    
    if using_postgres():
        cursor.execute(
            """
            SELECT d.hash, elem
            FROM documents d,
                 jsonb_array_elements_text(d.content::jsonb->'references') as elem
            WHERE elem IS NOT NULL
            """
        )
    else:
        cursor.execute(
            """
            SELECT d.hash, json_each.value
            FROM documents d,
                 json_each(json_extract(d.content, '$.references'))
            WHERE json_each.value IS NOT NULL
            """
        )
    return [(row[0], row[1]) for row in cursor.fetchall()]


def _get_document_info(connection: Any, doc_hash: str) -> Optional[Dict[str, Any]]:
    """Get minimal document info for graph display."""
    p = placeholder()
    cursor = connection.cursor()
    cursor.execute(
        f"SELECT hash, author, content FROM documents WHERE hash = {p}",
        (doc_hash,)
    )
    row = cursor.fetchone()
    if not row:
        return None
    content = json.loads(row[2])
    return {
        "hash": row[0],
        "author": row[1],
        "title": content.get("title", "Untitled"),
        "type": content.get("type"),
        "tags": content.get("tags", []),
    }


@router.get("/stats")
async def graph_stats(
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    """
    Get overall graph statistics.
    """
    cursor = connection.cursor()
    
    # Total nodes
    cursor.execute("SELECT COUNT(*) FROM documents")
    total_documents = cursor.fetchone()[0]
    
    # Total edges (citations)
    edges = _get_all_edges(connection)
    total_edges = len(edges)
    
    # Unique authors
    cursor.execute("SELECT COUNT(DISTINCT author) FROM documents")
    total_authors = cursor.fetchone()[0]
    
    # Documents by type
    type_extract = sql_json_extract("content", "$.type")
    cursor.execute(
        f"""
        SELECT {type_extract} as type, COUNT(*) as count
        FROM documents
        GROUP BY {type_extract}
        ORDER BY count DESC
        """
    )
    types = {row[0]: row[1] for row in cursor.fetchall()}
    
    # Most cited documents
    citation_counts: Dict[str, int] = defaultdict(int)
    for source, target in edges:
        citation_counts[target] += 1
    
    most_cited = sorted(citation_counts.items(), key=lambda x: x[1], reverse=True)[:5]
    most_cited_docs = []
    for doc_hash, count in most_cited:
        doc_info = _get_document_info(connection, doc_hash)
        if doc_info:
            doc_info["citation_count"] = count
            most_cited_docs.append(doc_info)
    
    return {
        "total_documents": total_documents,
        "total_citations": total_edges,
        "total_authors": total_authors,
        "document_types": types,
        "most_cited": most_cited_docs,
    }


@router.get("/clusters")
async def graph_clusters(
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    """
    Get topic clusters based on tags.
    Returns groups of documents that share similar tags.
    """
    cursor = connection.cursor()
    group_concat = sql_group_concat("dt.tag", ",")
    
    cursor.execute(
        f"""
        SELECT d.hash, d.content, {group_concat} as tags
        FROM documents d
        LEFT JOIN document_tags dt ON d.hash = dt.hash
        GROUP BY d.hash, d.content
        """
    )
    
    # Group by primary tag
    tag_clusters: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for row in cursor.fetchall():
        content = json.loads(row[1])
        tags = row[2].split(',') if row[2] else []
        primary_tag = tags[0] if tags else "untagged"
        
        tag_clusters[primary_tag].append({
            "hash": row[0],
            "title": content.get("title", "Untitled"),
            "type": content.get("type"),
            "tags": tags,
        })
    
    # Sort clusters by size and take top 10
    sorted_clusters = sorted(
        tag_clusters.items(),
        key=lambda x: len(x[1]),
        reverse=True
    )[:10]
    
    clusters = []
    for tag, docs in sorted_clusters:
        clusters.append({
            "tag": tag,
            "document_count": len(docs),
            "documents": docs[:5],  # Only include first 5 per cluster
        })
    
    return {
        "clusters": clusters,
        "total_clusters": len(tag_clusters),
    }


@router.get("/neighborhood/{doc_hash}")
async def graph_neighborhood(
    doc_hash: str,
    depth: int = Query(default=1, ge=1, le=3),
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    """
    Get the local neighborhood of a document.
    Returns documents within N hops (citations in either direction).
    """
    edges = _get_all_edges(connection)
    
    # Build adjacency lists
    outgoing: Dict[str, Set[str]] = defaultdict(set)  # doc -> docs it cites
    incoming: Dict[str, Set[str]] = defaultdict(set)  # doc -> docs that cite it
    
    for source, target in edges:
        outgoing[source].add(target)
        incoming[target].add(source)
    
    # BFS to find neighborhood
    visited: Set[str] = {doc_hash}
    frontier: Set[str] = {doc_hash}
    
    for _ in range(depth):
        next_frontier: Set[str] = set()
        for node in frontier:
            # Add neighbors
            next_frontier.update(outgoing.get(node, set()))
            next_frontier.update(incoming.get(node, set()))
        next_frontier -= visited
        visited.update(next_frontier)
        frontier = next_frontier
        if not frontier:
            break
    
    # Get document info for all visited nodes
    nodes = []
    for h in visited:
        doc_info = _get_document_info(connection, h)
        if doc_info:
            doc_info["is_root"] = h == doc_hash
            nodes.append(doc_info)
    
    # Build edges within neighborhood
    neighborhood_edges = []
    for source, target in edges:
        if source in visited and target in visited:
            neighborhood_edges.append({"source": source, "target": target})
    
    return {
        "root": doc_hash,
        "depth": depth,
        "nodes": nodes,
        "edges": neighborhood_edges,
    }


@router.get("/full")
async def graph_full(
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    """
    Get the full knowledge graph with all nodes and edges.
    Returns nodes (activity documents only, no identity) and edges (citations only).
    Includes timestamps for timeline visualization.
    """
    cursor = connection.cursor()
    
    # Get all documents, excluding identity documents
    cursor.execute(
        "SELECT hash, author, content, created_at FROM documents ORDER BY created_at ASC"
    )
    nodes = []
    node_ids: set = set()
    
    for row in cursor.fetchall():
        content = json.loads(row[2])
        doc_hash = row[0]
        author = row[1]
        created_at = row[3]
        doc_type = content.get("type")
        
        # Skip identity documents - only show activity
        if doc_type == "identity":
            continue
        
        nodes.append({
            "id": doc_hash,
            "author": author,
            "title": content.get("title", "Untitled"),
            "type": doc_type,
            "tags": content.get("tags", []),
            "created_at": created_at,
        })
        node_ids.add(doc_hash)
    
    # Get citation edges (only between non-identity documents)
    citation_edges = _get_all_edges(connection)
    edge_list = [
        {"source": src, "target": tgt, "type": "citation"}
        for src, tgt in citation_edges
        if src in node_ids and tgt in node_ids
    ]
    
    # Build citation counts for each document
    citation_counts: Dict[str, int] = defaultdict(int)
    cited_by: Dict[str, List[str]] = defaultdict(list)  # doc -> docs that cite it
    for src, tgt in citation_edges:
        if src in node_ids and tgt in node_ids:
            citation_counts[tgt] += 1
            cited_by[tgt].append(src)
    
    # Add citation count and cited_by to each node
    for node in nodes:
        node["citation_count"] = citation_counts.get(node["id"], 0)
        node["cited_by"] = cited_by.get(node["id"], [])
    
    # Get tag clusters for coloring/grouping
    tag_counts: Dict[str, int] = {}
    for node in nodes:
        for tag in node.get("tags", []):
            tag_counts[tag] = tag_counts.get(tag, 0) + 1
    
    # Top tags for clustering
    top_tags = sorted(tag_counts.items(), key=lambda x: x[1], reverse=True)[:10]
    
    return {
        "nodes": nodes,
        "edges": edge_list,
        "clusters": [{"tag": tag, "count": count} for tag, count in top_tags],
    }


@router.get("/path")
async def graph_path(
    from_hash: str = Query(..., alias="from"),
    to_hash: str = Query(..., alias="to"),
    connection: Any = Depends(db_session),
) -> Dict[str, Any]:
    """
    Find the shortest citation path between two documents.
    Returns the path or indicates if no path exists.
    """
    edges = _get_all_edges(connection)
    
    # Build bidirectional adjacency (for shortest path, ignore direction)
    adjacency: Dict[str, Set[str]] = defaultdict(set)
    for source, target in edges:
        adjacency[source].add(target)
        adjacency[target].add(source)
    
    # BFS to find shortest path
    if from_hash == to_hash:
        return {"path": [from_hash], "length": 0}
    
    visited = {from_hash}
    queue = [(from_hash, [from_hash])]
    
    while queue:
        current, path = queue.pop(0)
        for neighbor in adjacency.get(current, set()):
            if neighbor == to_hash:
                final_path = path + [neighbor]
                # Get document info for path
                path_docs = []
                for h in final_path:
                    doc_info = _get_document_info(connection, h)
                    if doc_info:
                        path_docs.append(doc_info)
                return {
                    "path": path_docs,
                    "length": len(final_path) - 1,
                }
            if neighbor not in visited:
                visited.add(neighbor)
                queue.append((neighbor, path + [neighbor]))
    
    return {
        "path": None,
        "length": -1,
        "message": "No path found between these documents",
    }
