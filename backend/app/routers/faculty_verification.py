from datetime import datetime, timezone
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.auth_guards import CurrentUser, get_current_user, require_role
from app.models.faculty_verification import (
    FacultyVerificationRequest,
    FacultyVerificationStatus,
)
from app.models.upload_permission import VerifiedFaculty

router = APIRouter(tags=["Faculty Verification"])


class FacultyVerificationCreate(BaseModel):
    faculty_name: str = Field(..., min_length=2, max_length=100)
    faculty_email: EmailStr
    department: str | None = Field(None, max_length=100)


class FacultyVerificationDecision(BaseModel):
    decision: FacultyVerificationStatus
    remarks: str | None = Field(None, max_length=1000)


@router.post("/api/faculty-verification-requests", status_code=201)
def create_verification_request(
    payload: FacultyVerificationCreate,
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role != "student":
        raise HTTPException(status_code=403, detail="Only students can request faculty verification")

    email = str(payload.faculty_email).strip().lower()

    if db.query(VerifiedFaculty).filter(
        VerifiedFaculty.email.ilike(email),
        VerifiedFaculty.is_active.is_(True),
    ).first():
        raise HTTPException(status_code=409, detail="This faculty member is already verified")

    existing = db.query(FacultyVerificationRequest).filter(
        FacultyVerificationRequest.faculty_email.ilike(email),
        FacultyVerificationRequest.status == FacultyVerificationStatus.PENDING,
    ).first()

    if existing:
        raise HTTPException(status_code=409, detail="A verification request for this email is already pending")

    request = FacultyVerificationRequest(
        requested_by=user.id,
        faculty_name=payload.faculty_name.strip(),
        faculty_email=email,
        department=(payload.department or "").strip() or None,
        status=FacultyVerificationStatus.PENDING,
    )

    db.add(request)
    db.commit()
    db.refresh(request)

    return {
        "id": request.id,
        "faculty_name": request.faculty_name,
        "faculty_email": request.faculty_email,
        "department": request.department,
        "status": request.status.value,
        "created_at": request.created_at,
    }

@router.get("/api/faculty-verification-requests/me")
def list_my_verification_requests(
    user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role != "student":
        raise HTTPException(
            status_code=403,
            detail="Only students can view their verification requests",
        )

    requests = (
        db.query(FacultyVerificationRequest)
        .filter(FacultyVerificationRequest.requested_by == user.id)
        .order_by(FacultyVerificationRequest.created_at.desc())
        .all()
    )

    return [
        {
            "id": item.id,
            "faculty_name": item.faculty_name,
            "faculty_email": item.faculty_email,
            "department": item.department,
            "status": item.status.value,
            "admin_remarks": item.admin_remarks,
            "created_at": item.created_at,
            "reviewed_at": item.reviewed_at,
        }
        for item in requests
    ]


@router.get("/api/admin/faculty-verification-requests")
def list_verification_requests(
    status_filter: FacultyVerificationStatus | None = None,
    admin: CurrentUser = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    query = db.query(FacultyVerificationRequest)

    if status_filter:
        query = query.filter(FacultyVerificationRequest.status == status_filter)

    requests = query.order_by(FacultyVerificationRequest.created_at.desc()).all()

    return [
        {
            "id": item.id,
            "requested_by": item.requested_by,
            "faculty_name": item.faculty_name,
            "faculty_email": item.faculty_email,
            "department": item.department,
            "status": item.status.value,
            "admin_remarks": item.admin_remarks,
            "created_at": item.created_at,
        }
        for item in requests
    ]


@router.post("/api/admin/faculty-verification-requests/{request_id}/decision")
def decide_verification_request(
    request_id: str,
    payload: FacultyVerificationDecision,
    admin: CurrentUser = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    if payload.decision not in (
        FacultyVerificationStatus.APPROVED,
        FacultyVerificationStatus.REJECTED,
    ):
        raise HTTPException(status_code=422, detail="Decision must be APPROVED or REJECTED")

    request = db.query(FacultyVerificationRequest).filter(
        FacultyVerificationRequest.id == request_id
    ).with_for_update().first()

    if not request:
        raise HTTPException(status_code=404, detail="Verification request not found")

    if request.status != FacultyVerificationStatus.PENDING:
        raise HTTPException(status_code=409, detail="This request has already been reviewed")

    if payload.decision == FacultyVerificationStatus.APPROVED:
        existing = db.query(VerifiedFaculty).filter(
            VerifiedFaculty.email.ilike(request.faculty_email)
        ).first()

        if existing:
            if not existing.is_active:
                existing.is_active = True
                existing.name = request.faculty_name
                existing.department = request.department or "Unspecified"
            else:
                raise HTTPException(status_code=409, detail="This email is already in the verified faculty directory")
        else:
            db.add(VerifiedFaculty(
                id=str(uuid.uuid4()),
                name=request.faculty_name,
                email=request.faculty_email,
                department=request.department or "Unspecified",
                is_active=True,
            ))

    request.status = payload.decision
    request.admin_remarks = payload.remarks
    request.reviewed_by = admin.id
    request.reviewed_at = datetime.now(timezone.utc)

    db.commit()

    return {
        "message": "Faculty verification request reviewed",
        "request_id": request.id,
        "status": request.status.value,
        "faculty_email": request.faculty_email,
    }
