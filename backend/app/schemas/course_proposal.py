from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


ProposalStatus = Literal[
    "DRAFT",
    "PENDING",
    "UNDER_REVIEW",
    "CHANGES_REQUESTED",
    "APPROVED",
    "REJECTED",
]

ProposalReviewAction = Literal[
    "approve",
    "reject",
    "request_changes",
]


class CourseProposalCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    description: str = Field(..., min_length=10)
    subject: str = Field(..., min_length=2, max_length=255)
    objectives: str = Field(..., min_length=5)
    planned_content: str = Field(..., min_length=5)
    content_format: str = Field(default="text", max_length=100)
    sample_asset_id: Optional[str] = None
    faculty_id: Optional[str] = None


class CourseProposalUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=255)
    description: Optional[str] = Field(None, min_length=10)
    subject: Optional[str] = Field(None, min_length=2, max_length=255)
    objectives: Optional[str] = Field(None, min_length=5)
    planned_content: Optional[str] = Field(None, min_length=5)
    content_format: Optional[str] = Field(None, max_length=100)
    sample_asset_id: Optional[str] = None
    faculty_id: Optional[str] = None


class CourseProposalVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    proposal_id: str
    version_number: int
    title: str
    description: str
    subject: str
    objectives: str
    planned_content: str
    content_format: str
    sample_asset_id: Optional[str] = None
    created_at: datetime


class CourseProposalReviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    proposal_id: str
    version_number: int
    reviewer_id: str
    action: ProposalReviewAction
    comment: Optional[str] = None
    rejection_reason: Optional[str] = None
    created_at: datetime


class CourseProposalDocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    proposal_id: str
    version_number: int
    uploader_id: str
    file_name: str
    mime_type: str
    file_size_bytes: int
    created_at: datetime


class CourseProposalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    student_id: str
    faculty_id: Optional[str] = None

    title: str
    description: str
    subject: str
    objectives: str
    planned_content: str
    content_format: str
    sample_asset_id: Optional[str] = None

    status: ProposalStatus
    current_version: int
    latest_feedback: Optional[str] = None

    linked_permission_id: Optional[str] = None
    unlocked_course_id: Optional[str] = None

    submitted_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    documents: list[CourseProposalDocumentResponse] = Field(default_factory=list)
    versions: list[CourseProposalVersionResponse] = Field(default_factory=list)
    reviews: list[CourseProposalReviewResponse] = Field(default_factory=list)


class CourseProposalReviewRequest(BaseModel):
    action: ProposalReviewAction
    comment: Optional[str] = Field(None, max_length=5000)
    rejection_reason: Optional[str] = Field(None, max_length=5000)

    @model_validator(mode="before")
    @classmethod
    def normalize_review_fields(cls, values):
        if not isinstance(values, dict):
            return values

        values = values.copy()

        if "action" not in values and "decision" in values:
            values["action"] = values["decision"]

        if "comment" not in values and "feedback" in values:
            values["comment"] = values["feedback"]

        return values

    @field_validator("comment", "rejection_reason")
    @classmethod
    def strip_optional_text(cls, value):
        if value is None:
            return None
        value = value.strip()
        return value or None

class CreatorStudioAccessResponse(BaseModel):
    proposal_id: str
    proposal_status: ProposalStatus
    can_access_creator_studio: bool
    linked_permission_id: Optional[str] = None
    unlocked_course_id: Optional[str] = None
    message: str


class CourseProposalLinkPermissionRequest(BaseModel):
    permission_id: str = Field(..., min_length=1, max_length=36)


