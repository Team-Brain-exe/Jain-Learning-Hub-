
from datetime import datetime
from typing import List, Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.models.course_proposal import ProposalReviewAction, ProposalStatus


# ----------------- PROPOSAL CREATE / UPDATE -----------------

class CourseProposalCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    description: str = Field(..., min_length=10, max_length=4000)
    subject: str = Field(..., min_length=2, max_length=120)
    objectives: str = Field(..., min_length=5, max_length=4000)
    planned_content: str = Field(..., min_length=5, max_length=8000)
    content_format: str = Field("mixed", min_length=2, max_length=50)
    sample_asset_id: Optional[str] = Field(None, max_length=36)
    faculty_id: Optional[str] = Field(None, min_length=1, max_length=50)


class CourseProposalUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=255)
    description: Optional[str] = Field(None, min_length=10, max_length=4000)
    subject: Optional[str] = Field(None, min_length=2, max_length=120)
    objectives: Optional[str] = Field(None, min_length=5, max_length=4000)
    planned_content: Optional[str] = Field(None, min_length=5, max_length=8000)
    content_format: Optional[str] = Field(None, min_length=2, max_length=50)
    sample_asset_id: Optional[str] = Field(None, max_length=36)
    faculty_id: Optional[str] = Field(None, min_length=1, max_length=50)


# Compatibility names used by the PR65 router.
CourseProposalCreate = CourseProposalCreateRequest
CourseProposalUpdate = CourseProposalUpdateRequest


# ----------------- REVIEWER ASSIGNMENT -----------------

class ProposalReviewerAssignRequest(BaseModel):
    faculty_id: str = Field(..., min_length=1, max_length=50)


# ----------------- PROPOSAL VERSION -----------------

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


ProposalVersionResponse = CourseProposalVersionResponse


# ----------------- PROPOSAL DOCUMENT -----------------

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


ProposalDocumentResponse = CourseProposalDocumentResponse


# ----------------- PROPOSAL REVIEW RESPONSE -----------------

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


ProposalReviewResponse = CourseProposalReviewResponse


# ----------------- PROPOSAL REVIEW REQUEST -----------------

class ProposalReviewDecisionRequest(BaseModel):
    action: Optional[ProposalReviewAction] = None
    decision: Optional[ProposalReviewAction] = None
    comment: Optional[str] = Field(None, max_length=5000)
    feedback: Optional[str] = Field(None, max_length=5000)
    rejection_reason: Optional[str] = Field(None, max_length=5000)

    @model_validator(mode="before")
    @classmethod
    def normalize_review_fields(cls, values):
        if not isinstance(values, dict):
            return values

        values = values.copy()

        if values.get("action") is None and values.get("decision") is not None:
            values["action"] = values["decision"]

        if values.get("comment") is None and values.get("feedback") is not None:
            values["comment"] = values["feedback"]

        return values

    @field_validator("comment", "feedback", "rejection_reason")
    @classmethod
    def strip_optional_text(cls, value):
        if value is None:
            return None

        value = value.strip()
        return value or None

    @property
    def resolved_action(self) -> Optional[ProposalReviewAction]:
        return self.action or self.decision

    @property
    def resolved_comment(self) -> Optional[str]:
        return self.comment if self.comment is not None else self.feedback

    @model_validator(mode="after")
    def validate_decision_and_feedback(self):
        selected_action = self.action or self.decision

        if selected_action is None:
            raise ValueError("Either 'action' or 'decision' is required.")

        has_comment = bool(
            self.resolved_comment and self.resolved_comment.strip()
        )
        has_reason = bool(
            self.rejection_reason and self.rejection_reason.strip()
        )

        if selected_action == ProposalReviewAction.REJECT:
            if not (has_reason or has_comment):
                raise ValueError(
                    "rejection_reason or feedback/comment is required "
                    "when rejecting a proposal."
                )

        if selected_action == ProposalReviewAction.REQUEST_CHANGES:
            if not (has_comment or has_reason):
                raise ValueError(
                    "feedback/comment or rejection_reason is required "
                    "when requesting changes."
                )

        return self


# Compatibility name used by the PR65 router.
CourseProposalReviewRequest = ProposalReviewDecisionRequest


# ----------------- COURSE PROPOSAL RESPONSE -----------------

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

    documents: List[CourseProposalDocumentResponse] = Field(
        default_factory=list
    )
    versions: List[CourseProposalVersionResponse] = Field(
        default_factory=list
    )
    reviews: List[CourseProposalReviewResponse] = Field(
        default_factory=list
    )


# ----------------- CREATOR STUDIO ACCESS -----------------

class CreatorStudioAccessResponse(BaseModel):
    proposal_id: str
    proposal_status: ProposalStatus
    can_access_creator_studio: bool
    linked_permission_id: Optional[str] = None
    unlocked_course_id: Optional[str] = None
    message: str


# Compatibility name used by the main router.
CreatorStudioPermissionResponse = CreatorStudioAccessResponse


# ----------------- PERMISSION LINKING -----------------

class CourseProposalLinkPermissionRequest(BaseModel):
    permission_id: str = Field(..., min_length=1, max_length=36)
