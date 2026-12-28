import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, Text, Integer, Boolean, DateTime, Enum,
    ForeignKey, UniqueConstraint
)
from sqlalchemy.orm import relationship, backref

from app.database import Base


class VersionStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    IN_REVIEW = "IN_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    CHANGES_REQUESTED = "CHANGES_REQUESTED"


class LessonVersion(Base):
    """One saved revision of a lesson. The Lesson row holds only what learners see."""
    __tablename__ = "lesson_versions"
    __table_args__ = (UniqueConstraint("lesson_id", "version_number"),)

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    lesson_id = Column(String(36), ForeignKey("lessons.id"), nullable=False, index=True)
    version_number = Column(Integer, nullable=False)
    title = Column(String(255), nullable=False)
    content = Column(Text)
    duration_minutes = Column(Integer, default=10, nullable=False)
    media_asset_id = Column(String(36), ForeignKey("media_assets.id"))
    status = Column(Enum(VersionStatus), default=VersionStatus.DRAFT, nullable=False)
    feedback = Column(Text)
    reviewer_id = Column(String(50))
    is_live = Column(Boolean, default=False, nullable=False)
    publish_at = Column(DateTime)  # naive UTC; persisted scheduled time
    published_at = Column(DateTime)
    published_by = Column(String(50), ForeignKey("users.id"), nullable=True)
    submitted_at = Column(DateTime)
    reviewed_at = Column(DateTime)
    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )

    lesson = relationship(
        "Lesson",
        backref=backref(
            "versions",
            cascade="all, delete-orphan",
            order_by="LessonVersion.version_number"
        )
    )
