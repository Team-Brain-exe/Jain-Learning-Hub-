import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


class ProposalStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    PENDING = "PENDING"
    UNDER_REVIEW = "UNDER_REVIEW"
    CHANGES_REQUESTED = "CHANGES_REQUESTED"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class ProposalReviewAction(str, enum.Enum):
    APPROVE = "approve"
    REJECT = "reject"
    REQUEST_CHANGES = "request_changes"


class CourseProposal(Base):
    __tablename__ = "course_proposals"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    student_id = Column(String(50), nullable=False, index=True)
    faculty_id = Column(String(50), nullable=True, index=True)

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    subject = Column(String(120), nullable=False)
    objectives = Column(Text, nullable=False)
    planned_content = Column(Text, nullable=False)
    content_format = Column(String(50), nullable=False, default="mixed")
    sample_asset_id = Column(String(36), nullable=True)

    status = Column(
        Enum(ProposalStatus),
        nullable=False,
        default=ProposalStatus.DRAFT,
    )
    current_version = Column(Integer, nullable=False, default=1)
    latest_feedback = Column(Text, nullable=True)

    # Bridges an approved proposal to UploadPermission (for Danwin's lesson-workflow)
    # and locks Creator Studio access to one specific Course.
    linked_permission_id = Column(
        String(36),
        ForeignKey("upload_permissions.id"),
        nullable=True,
        index=True,
    )
    unlocked_course_id = Column(
        String(36),
        ForeignKey("courses.id"),
        nullable=True,
        unique=True,
        index=True,
    )

    submitted_at = Column(DateTime(timezone=True), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    documents = relationship(
        "CourseProposalDocument",
        back_populates="proposal",
        cascade="all, delete-orphan",
        order_by="CourseProposalDocument.created_at.asc()",
    )
    versions = relationship(
        "CourseProposalVersion",
        back_populates="proposal",
        cascade="all, delete-orphan",
        order_by="CourseProposalVersion.version_number.asc()",
    )
    reviews = relationship(
        "CourseProposalReview",
        back_populates="proposal",
        cascade="all, delete-orphan",
        order_by="CourseProposalReview.created_at.asc()",
    )


class CourseProposalDocument(Base):
    __tablename__ = "course_proposal_documents"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    proposal_id = Column(
        String(36),
        ForeignKey("course_proposals.id"),
        nullable=False,
        index=True,
    )
    version_number = Column(Integer, nullable=False, default=1)
    uploader_id = Column(String(50), nullable=False, index=True)

    file_name = Column(String(255), nullable=False)
    mime_type = Column(String(100), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    storage_key = Column(String(500), nullable=False, unique=True)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    proposal = relationship("CourseProposal", back_populates="documents")


class CourseProposalVersion(Base):
    __tablename__ = "course_proposal_versions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    proposal_id = Column(
        String(36),
        ForeignKey("course_proposals.id"),
        nullable=False,
        index=True,
    )
    version_number = Column(Integer, nullable=False)

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    subject = Column(String(120), nullable=False)
    objectives = Column(Text, nullable=False)
    planned_content = Column(Text, nullable=False)
    content_format = Column(String(50), nullable=False, default="mixed")
    sample_asset_id = Column(String(36), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    proposal = relationship("CourseProposal", back_populates="versions")


class CourseProposalReview(Base):
    __tablename__ = "course_proposal_reviews"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    proposal_id = Column(
        String(36),
        ForeignKey("course_proposals.id"),
        nullable=False,
        index=True,
    )
    version_number = Column(Integer, nullable=False)
    reviewer_id = Column(String(50), nullable=False, index=True)

    action = Column(Enum(ProposalReviewAction), nullable=False)
    comment = Column(Text, nullable=True)
    rejection_reason = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    proposal = relationship("CourseProposal", back_populates="reviews")
