import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, String, Integer, DateTime, ForeignKey
from app.database import Base


class PermissionProposalDocument(Base):
    __tablename__ = "permission_proposal_documents"

    id = Column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4())
    )

    permission_id = Column(
        String(36),
        ForeignKey("upload_permissions.id"),
        nullable=False,
        index=True
    )

    uploader_id = Column(String(50), nullable=False, index=True)

    file_name = Column(String(255), nullable=False)
    mime_type = Column(String(100), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    storage_key = Column(String(500), nullable=False, unique=True)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )
