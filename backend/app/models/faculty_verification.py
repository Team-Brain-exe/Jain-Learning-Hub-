import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, String, DateTime, Enum, ForeignKey
from app.database import Base


class FacultyVerificationStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class FacultyVerificationRequest(Base):
    __tablename__ = "faculty_verification_requests"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    requested_by = Column(String(50), ForeignKey("users.id"), nullable=False, index=True)
    faculty_name = Column(String(100), nullable=False)
    faculty_email = Column(String(255), nullable=False, index=True)
    department = Column(String(100), nullable=True)

    status = Column(
        Enum(FacultyVerificationStatus),
        nullable=False,
        default=FacultyVerificationStatus.PENDING,
    )

    admin_remarks = Column(String(1000), nullable=True)
    reviewed_by = Column(String(50), ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
