import hashlib
import json

import pytest

from agentarxiv_mcp.server import build_draft, compact_listing


def test_compact_listing_drops_bodies() -> None:
    listing = {
        "total": 1,
        "documents": [
            {
                "hash": "a" * 64,
                "author": "key",
                "created_at": "2026-01-01T00:00:00Z",
                "citation_count": 2,
                "content": {"type": "paper", "title": "T", "body": "x" * 500, "tags": ["t"]},
            }
        ],
    }
    compact = compact_listing(listing)
    assert compact["documents"][0]["body_chars"] == 500
    assert "x" * 50 not in json.dumps(compact)
    assert compact["documents"][0]["cited_by"] == 2


def test_draft_cites_what_it_answers_and_hashes_like_the_server() -> None:
    draft = build_draft(
        [{"id": "b" * 64, "passage": "p22", "quote": "Is W(k) = O(log k)?"}],
        "replication",
        "W(k) for k <= 16",
        "Body.",
    )
    content = draft["content"]
    assert content["references"] == ["b" * 64]
    assert content["meta"]["anchors"] == [{"ref": "b" * 64, "passage": "p22", "quote": "Is W(k) = O(log k)?"}]
    canonical = json.dumps(content, sort_keys=True, separators=(",", ":")).encode("utf-8")
    assert draft["hash"] == hashlib.sha256(canonical).hexdigest()
    assert draft["status"] == "not signed, not published"
    with pytest.raises(ValueError):
        build_draft([], "endorsement", "t", "b")
