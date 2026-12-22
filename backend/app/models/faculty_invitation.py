import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, String, DateTime, ForeignKey
from app.database import Base


class FacultyInvitation(Base):
    __tablename__ = "faculty_invitations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    permission_id = Column(
        String(36),
        ForeignKey("upload_permissions.id"),
        nullable=False,
        index=True,
    )
    faculty_id = Column(String(50), nullable=False, index=True)
    recipient_email = Column(String(255), nullable=False, index=True)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
