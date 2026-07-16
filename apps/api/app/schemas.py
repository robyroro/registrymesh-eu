from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: str = Field(min_length=8, max_length=256)


class UserResponse(ORMModel):
    id: str
    email: str
    display_name: str
    locale: str
    workspace_id: str
    workspace_name: str
    role: str


class InvestigationCreate(BaseModel):
    title: str = Field(min_length=3, max_length=240)
    description: str = Field(default="", max_length=5000)
    status: str = "draft"
    tags: list[str] = []
    questions: list[str] = []
    scope: str = ""


class EvidenceCreate(BaseModel):
    investigation_id: str
    title: str = Field(min_length=3, max_length=300)
    description: str = ""
    source_document_id: str
    excerpt: str = Field(default="", max_length=10000)
    entity_ids: list[str] = []
    relationship_ids: list[str] = []
    investigator_note: str = Field(default="", max_length=10000)
    tags: list[str] = []


class NoteCreate(BaseModel):
    investigation_id: str
    markdown: str = Field(min_length=1, max_length=20000)
    mentions: list[str] = []
    tags: list[str] = []
    pinned: bool = False


class ResolutionDecision(BaseModel):
    decision: str
    canonical_values: dict[str, Any] = {}

    @field_validator("decision")
    @classmethod
    def valid_decision(cls, value: str) -> str:
        allowed = {"confirm", "reject", "postpone"}
        if value not in allowed:
            raise ValueError(f"decision must be one of {sorted(allowed)}")
        return value


class ReportCreate(BaseModel):
    format: str = "pdf"

    @field_validator("format")
    @classmethod
    def valid_format(cls, value: str) -> str:
        if value not in {"pdf", "html", "markdown", "json"}:
            raise ValueError("Unsupported report format")
        return value


class Page(BaseModel):
    items: list[dict[str, Any]]
    page: int
    page_size: int
    total: int
    pages: int
