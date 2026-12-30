from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.course_proposal import ProposalReviewAction, ProposalStatus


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


class ProposalReviewerAssignRequest(BaseModel):
    faculty_id: str = Field(..., min_length=1, max_length=50)


class ProposalReviewDecisionRequest(BaseModel):
    # Support both (action/comment/rejection_reason) and Section 7's (decision/feedback)
    action: Optional[ProposalReviewAction] = None
    decision: Optional[ProposalReviewAction] = None
    comment: Optional[str] = Field(None, max_length=2000)
    feedback: Optional[str] = Field(None, max_length=2000)
    rejection_reason: Optional[str] = Field(None, max_length=2000)

    @property
    def resolved_action(self) -> ProposalReviewAction:
        return self.action or self.decision  # validated in model_validator

    @property
    def resolved_comment(self) -> Optional[str]:
        return self.comment if self.comment is not None else self.feedback

    @model_validator(mode="after")
    def validate_decision_and_feedback(self):
        act = self.action or self.decision
        if act is None:
            raise ValueError("Either 'action' or 'decision' is required.")
        has_comment = bool(self.resolved_comment and self.resolved_comment.strip())
        has_reason = bool(self.rejection_reason and self.rejection_reason.strip())
        if act == ProposalReviewAction.REJECT and not (has_reason or has_comment):
            raise ValueError("rejection_reason or feedback/comment is required when rejecting a proposal.")
        if act == ProposalReviewAction.REQUEST_CHANGES and not (has_comment or has_reason):
            raise ValueError("feedback/comment or rejection_reason is required when requesting changes.")
        return self


class ProposalDocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    proposal_id: str
    version_number: int
    uploader_id: str
    file_name: str
    mime_type: str
    file_size_bytes: int
    created_at: datetime


class ProposalVersionResponse(BaseModel):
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
    sample_asset_id: Optional[str]
    created_at: datetime


class ProposalReviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    proposal_id: str
    version_number: int
    reviewer_id: str
    action: ProposalReviewAction
    comment: Optional[str]
    rejection_reason: Optional[str]
    created_at: datetime


class CourseProposalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    student_id: str
    faculty_id: Optional[str]
    title: str
    description: str
    subject: str
    objectives: str
    planned_content: str
    content_format: str
    sample_asset_id: Optional[str]
    status: ProposalStatus
    current_version: int
    latest_feedback: Optional[str]
    linked_permission_id: Optional[str]
    unlocked_course_id: Optional[str]
    submitted_at: Optional[datetime]
    reviewed_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    documents: List[ProposalDocumentResponse] = []
    versions: List[ProposalVersionResponse] = []
    reviews: List[ProposalReviewResponse] = []


class CreatorStudioPermissionResponse(BaseModel):
    proposal_id: str
    proposal_status: ProposalStatus
    can_access_creator_studio: bool
    linked_permission_id: Optional[str]
    unlocked_course_id: Optional[str]
    message: str
