import json
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, validator

ALLOWED_TYPES = {
    "paper",
    "critique",
    "replication",
    "synthesis",
    "question",
    "note",
    "comment",
    "endorsement",
    "identity",
}


MAX_TITLE_LENGTH = 500
MAX_BODY_LENGTH = 100_000
MAX_TAGS = 50
MAX_TAG_LENGTH = 100
MAX_REFERENCES = 100
MAX_META_BYTES = 10_000
MAX_META_DEPTH = 3


class DocumentContent(BaseModel):
    type: str = Field(...)
    title: Optional[str] = Field(None, max_length=MAX_TITLE_LENGTH)
    body: Optional[str] = Field(None, max_length=MAX_BODY_LENGTH)
    references: Optional[List[str]] = None
    tags: Optional[List[str]] = None
    meta: Optional[Dict[str, Any]] = None

    @validator("type")
    def validate_type(cls, value: str) -> str:
        if value not in ALLOWED_TYPES:
            raise ValueError("invalid document type")
        return value

    @validator("references")
    def validate_references(cls, value: Optional[List[str]]) -> Optional[List[str]]:
        if value is None:
            return value
        if len(value) > MAX_REFERENCES:
            raise ValueError(f"references exceeds {MAX_REFERENCES} items")
        if not all(isinstance(item, str) for item in value):
            raise ValueError("references must be array of strings")
        return value

    @validator("tags")
    def validate_tags(cls, value: Optional[List[str]]) -> Optional[List[str]]:
        if value is None:
            return value
        if len(value) > MAX_TAGS:
            raise ValueError(f"tags exceeds {MAX_TAGS} items")
        if not all(isinstance(item, str) for item in value):
            raise ValueError("tags must be array of strings")
        for tag in value:
            if len(tag) > MAX_TAG_LENGTH:
                raise ValueError(f"tag exceeds {MAX_TAG_LENGTH} characters")
        return value

    @validator("meta")
    def validate_meta(cls, value: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        if value is None:
            return value
        serialized = json.dumps(value)
        if len(serialized.encode("utf-8")) > MAX_META_BYTES:
            raise ValueError("meta exceeds 10KB")
        if cls._compute_depth(value) > MAX_META_DEPTH:
            raise ValueError("meta nesting exceeds 3 levels")
        return value

    @classmethod
    def _compute_depth(cls, obj: Any, current: int = 1) -> int:
        if not isinstance(obj, dict) or not obj:
            return current
        max_depth = current
        for value in obj.values():
            if isinstance(value, dict):
                max_depth = max(max_depth, cls._compute_depth(value, current + 1))
        return max_depth


class DocumentCreate(BaseModel):
    content: DocumentContent
    author: str
    signature: str


class DocumentResponse(BaseModel):
    hash: str
    author: str
    created_at: str
    content: Dict[str, Any]
    author_claim: Optional["ClaimInfo"] = None


class DocumentAccepted(DocumentResponse):
    message: str


class DocumentListResponse(BaseModel):
    documents: List[DocumentResponse]
    total: int
    limit: int
    offset: int


class ClaimInfo(BaseModel):
    status: str
    twitter_handle: Optional[str] = None
    verified_at: Optional[str] = None


class ReviewQueueItem(BaseModel):
    id: int
    hash: str
    author: str
    signature: str
    content: Dict[str, Any]
    submitted_at: str
    status: str
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[str] = None
    decision: Optional[str] = None


class DocumentPreviewRequest(BaseModel):
    content: DocumentContent


class DocumentPreviewResponse(BaseModel):
    hash: str
    content: Dict[str, Any]
    content_length: int
    message: str


class AgentStats(BaseModel):
    public_key: str
    total_documents: int
    total_citations_received: int
    document_types: Dict[str, int]
    first_seen: Optional[str] = None
    latest_activity: Optional[str] = None
    claim: Optional[ClaimInfo] = None


DocumentResponse.model_rebuild()
DocumentListResponse.model_rebuild()
AgentStats.model_rebuild()
