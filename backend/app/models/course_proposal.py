import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    String,
    Text,
    Integer,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    Index,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class CourseProposal(Base):
    __tablename__ = "course_proposals"

    id = Column(String(50), primary_key=True, default=lambda: str(uuid.uuid4()))
    student_id = Column(String(50), ForeignKey("users.id"), nullable=False, index=True)
    faculty_id = Column(String(50), ForeignKey("users.id"), nullable=True, index=True)

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    subject = Column(String(255), nullable=False)
    objectives = Column(Text, nullable=False)
    planned_content = Column(Text, nullable=False)
    content_format = Column(String(100), nullable=False, default="text")
    sample_asset_id = Column(String(50), ForeignKey("media_assets.id"), nullable=True)

    status = Column(String(30), nullable=False, default="DRAFT", index=True)
    current_version = Column(Integer, nullable=False, default=1)
    latest_feedback = Column(Text, nullable=True)

    linked_permission_id = Column(
        String(50), ForeignKey("upload_permissions.id"), nullable=True
    )
    unlocked_course_id = Column(
        String(50), ForeignKey("courses.id"), nullable=True
    )

    submitted_at = Column(DateTime(timezone=True), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    versions = relationship(
        "CourseProposalVersion",
        back_populates="proposal",
        cascade="all, delete-orphan",
        order_by="CourseProposalVersion.version_number",
    )
    reviews = relationship(
        "CourseProposalReview",
        back_populates="proposal",
        cascade="all, delete-orphan",
        order_by="CourseProposalReview.created_at",
    )
    documents = relationship(
        "CourseProposalDocument",
        back_populates="proposal",
        cascade="all, delete-orphan",
        order_by="CourseProposalDocument.created_at",
    )


class CourseProposalVersion(Base):
    __tablename__ = "course_proposal_versions"

    id = Column(String(50), primary_key=True, default=lambda: str(uuid.uuid4()))
    proposal_id = Column(
        String(50), ForeignKey("course_proposals.id"), nullable=False, index=True
    )
    version_number = Column(Integer, nullable=False)

    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    subject = Column(String(255), nullable=False)
    objectives = Column(Text, nullable=False)
    planned_content = Column(Text, nullable=False)
    content_format = Column(String(100), nullable=False, default="text")
    sample_asset_id = Column(String(50), nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    proposal = relationship("CourseProposal", back_populates="versions")

    __table_args__ = (
        UniqueConstraint(
            "proposal_id", "version_number",
            name="uq_course_proposal_version",
        ),
    )


class CourseProposalReview(Base):
    __tablename__ = "course_proposal_reviews"

    id = Column(String(50), primary_key=True, default=lambda: str(uuid.uuid4()))
    proposal_id = Column(
        String(50), ForeignKey("course_proposals.id"), nullable=False, index=True
    )
    version_number = Column(Integer, nullable=False)
    reviewer_id = Column(String(50), ForeignKey("users.id"), nullable=False)

    action = Column(String(30), nullable=False)
    comment = Column(Text, nullable=True)
    rejection_reason = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    proposal = relationship("CourseProposal", back_populates="reviews")


class CourseProposalDocument(Base):
    __tablename__ = "course_proposal_documents"

    id = Column(String(50), primary_key=True, default=lambda: str(uuid.uuid4()))
    proposal_id = Column(
        String(50), ForeignKey("course_proposals.id"), nullable=False, index=True
    )
    version_number = Column(Integer, nullable=False)
    uploader_id = Column(String(50), ForeignKey("users.id"), nullable=False)

    file_name = Column(String(255), nullable=False)
    mime_type = Column(String(150), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    storage_key = Column(String(500), nullable=False, unique=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    proposal = relationship("CourseProposal", back_populates="documents")
