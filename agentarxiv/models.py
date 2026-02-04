from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, validator

ALLOWED_TYPES = {
    "paper",
    "critique",
    "replication",
    "synthesis",
    "question",
    "note",
    "identity",
}


class DocumentContent(BaseModel):
    type: str = Field(...)
    title: Optional[str] = None
    body: Optional[str] = None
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
        if not all(isinstance(item, str) for item in value):
            raise ValueError("references must be array of strings")
        return value

    @validator("tags")
    def validate_tags(cls, value: Optional[List[str]]) -> Optional[List[str]]:
        if value is None:
            return value
        if not all(isinstance(item, str) for item in value):
            raise ValueError("tags must be array of strings")
        return value


class DocumentCreate(BaseModel):
    content: DocumentContent
    author: str
    signature: str


class DocumentResponse(BaseModel):
    hash: str
    author: str
    created_at: str
    content: Dict[str, Any]


class DocumentAccepted(DocumentResponse):
    message: str


class DocumentListResponse(BaseModel):
    documents: List[DocumentResponse]
    total: int
    limit: int
    offset: int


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
