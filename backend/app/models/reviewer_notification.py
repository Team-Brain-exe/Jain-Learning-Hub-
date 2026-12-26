import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, String, DateTime, ForeignKey, UniqueConstraint
from app.database import Base


class ReviewerNotification(Base):
    __tablename__ = "reviewer_notifications"

    __table_args__ = (
        UniqueConstraint(
            "course_id",
            "reviewer_id",
            name="uq_reviewer_notification_course_reviewer",
        ),
    )

    id = Column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    course_id = Column(
        String(36),
        ForeignKey("courses.id"),
        nullable=False,
        index=True,
    )
    reviewer_id = Column(
        String(50),
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )
    status = Column(String(20), nullable=False, default="PENDING")
    error_message = Column(String(500), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    sent_at = Column(DateTime(timezone=True), nullable=True)
