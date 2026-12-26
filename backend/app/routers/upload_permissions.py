
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.upload_permission import (
    UploadPermission,
    PermissionStatus,
    VerifiedFaculty,
)
from app.models.faculty_invitation import FacultyInvitation
from app.models.user import User
from app.models.permission_proposal_document import PermissionProposalDocument

from app.services.faculty_invitation_service import (
    generate_invitation_token,
    hash_invitation_token,
    is_invitation_expired,
)

from app.schemas.upload_permission import (
    UploadPermissionCreateRequest,
    UploadPermissionResponse,
    FacultyDecisionRequest,
    FacultyDirectoryItem,
)

from app.core.auth_guards import (
    get_current_user,
    require_role,
    CurrentUser,
)
from app.services.notification_service import EmailNotificationService

router = APIRouter(tags=["Upload Permissions"])


def enrich_permission_with_student(
    permission: UploadPermission,
    db: Session,
) -> dict:
    student = db.query(User).filter(User.id == permission.student_id).first()

    return {
        "id": permission.id,
        "student_id": permission.student_id,
        "student_name": student.name if student else None,
        "student_email": student.email if student else None,
        "student_department": None,
        "faculty_id": permission.faculty_id,
        "title": permission.title,
        "content_type": permission.content_type,
        "format": permission.format,
        "description": permission.description,
        "consent_declared": permission.consent_declared,
        "consent_declared_at": permission.consent_declared_at,
        "status": permission.status,
        "remarks": permission.remarks,
        "decision_timestamp": permission.decision_timestamp,
        "created_at": permission.created_at,
        "updated_at": permission.updated_at,
    }


# --------------------------------------------------
# FACULTY DIRECTORY
# --------------------------------------------------

@router.get(
    "/api/faculty/directory",
    response_model=List[FacultyDirectoryItem],
)
def list_verified_faculty(
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    return (
        db.query(VerifiedFaculty)
        .filter(VerifiedFaculty.is_active == True)
        .all()
    )


# --------------------------------------------------
# STUDENT CREATES FACULTY PERMISSION REQUEST
# --------------------------------------------------

@router.post(
    "/api/upload-permissions",
    response_model=UploadPermissionResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_upload_permission_request(
    payload: UploadPermissionCreateRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    faculty = (
        db.query(VerifiedFaculty)
        .filter(
            VerifiedFaculty.id == payload.faculty_id,
            VerifiedFaculty.is_active.is_(True),
        )
        .first()
    )

    if not faculty:
        raise HTTPException(
            status_code=400,
            detail="Invalid or unverified faculty member.",
        )

    permission = UploadPermission(
        student_id=user.id,
        faculty_id=faculty.id,
        title=payload.title,
        content_type=payload.content_type,
        format=payload.format,
        description=payload.description,
        consent_declared=payload.consent_declared,
        consent_declared_at=datetime.now(timezone.utc),
        status=PermissionStatus.PENDING,
    )

    db.add(permission)
    db.commit()
    db.refresh(permission)

    return permission


# --------------------------------------------------
# STUDENT VIEWS THEIR REQUESTS
# --------------------------------------------------

@router.get(
    "/api/upload-permissions/me",
    response_model=List[UploadPermissionResponse],
)
def get_my_upload_permissions(
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    return (
        db.query(UploadPermission)
        .filter(UploadPermission.student_id == user.id)
        .order_by(UploadPermission.created_at.desc())
        .all()
    )


# --------------------------------------------------
# AUTHENTICATED FACULTY DASHBOARD
# --------------------------------------------------

@router.get(
    "/api/faculty/upload-permissions",
    response_model=List[UploadPermissionResponse],
)
def get_faculty_assigned_permissions(
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("faculty")),
):
    permissions = (
        db.query(UploadPermission)
        .filter(UploadPermission.faculty_id == user.id)
        .order_by(UploadPermission.created_at.desc())
        .all()
    )

    return [
        enrich_permission_with_student(permission, db)
        for permission in permissions
    ]


@router.get(
    "/api/faculty/upload-permissions/{id}",
    response_model=UploadPermissionResponse,
)
def get_faculty_permission_detail(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("faculty")),
):
    permission = (
        db.query(UploadPermission)
        .filter(UploadPermission.id == id)
        .first()
    )

    if not permission:
        raise HTTPException(404, "Upload permission request not found")

    if permission.faculty_id != user.id:
        raise HTTPException(403, "You are not the assigned faculty reviewer")

    return enrich_permission_with_student(permission, db)


@router.post(
    "/api/faculty/upload-permissions/{id}/decision",
    response_model=UploadPermissionResponse,
)
def submit_faculty_decision(
    id: str,
    payload: FacultyDecisionRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("faculty")),
):
    permission = (
        db.query(UploadPermission)
        .filter(UploadPermission.id == id)
        .first()
    )

    if not permission:
        raise HTTPException(404, "Upload permission request not found")

    if permission.faculty_id != user.id:
        raise HTTPException(403, "You are not authorized to decide this request")

    if permission.status != PermissionStatus.PENDING:
        raise HTTPException(400, "Conflict: This request has already been decided")

    if payload.decision == PermissionStatus.REJECTED and not (
        payload.remarks and payload.remarks.strip()
    ):
        raise HTTPException(400, "Remarks are required when rejecting a proposal")

    permission.status = payload.decision
    permission.remarks = payload.remarks.strip() if payload.remarks else None
    permission.decision_timestamp = datetime.now(timezone.utc)

    db.commit()
    db.refresh(permission)

    return enrich_permission_with_student(permission, db)


# --------------------------------------------------
# PUBLIC INVITATION VALIDATION
# --------------------------------------------------

def get_public_invitation_permission(token: str, db: Session):
    if not token or len(token) > 200:
        raise HTTPException(404, "Invalid or expired invitation")

    invitation = (
        db.query(FacultyInvitation)
        .filter(FacultyInvitation.token_hash == hash_invitation_token(token))
        .first()
    )

    if (
        not invitation
        or invitation.used_at is not None
        or is_invitation_expired(invitation.expires_at)
    ):
        raise HTTPException(404, "Invalid or expired invitation")

    faculty = (
        db.query(VerifiedFaculty)
        .filter(
            VerifiedFaculty.id == invitation.faculty_id,
            VerifiedFaculty.is_active == True,
            VerifiedFaculty.email == invitation.recipient_email,
        )
        .first()
    )

    permission = (
        db.query(UploadPermission)
        .filter(UploadPermission.id == invitation.permission_id)
        .first()
    )

    if (
        not faculty
        or not permission
        or permission.faculty_id != invitation.faculty_id
        or permission.status != PermissionStatus.PENDING
    ):
        raise HTTPException(404, "Proposal is unavailable")

    return permission


@router.post("/api/upload-permissions/{permission_id}/send-invitation")
def send_faculty_invitation(
    permission_id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    permission = (
        db.query(UploadPermission)
        .filter(
            UploadPermission.id == permission_id,
            UploadPermission.student_id == user.id,
        )
        .first()
    )

    if not permission:
        raise HTTPException(404, "Permission request not found")

    if permission.status != PermissionStatus.PENDING:
        raise HTTPException(409, "This permission request is no longer pending")

    documents = (
        db.query(PermissionProposalDocument)
        .filter(PermissionProposalDocument.permission_id == permission.id)
        .all()
    )

    if not documents:
        raise HTTPException(
            400,
            "Upload at least one proposal document before sending the invitation.",
        )

    existing = (
        db.query(FacultyInvitation)
        .filter(FacultyInvitation.permission_id == permission.id)
        .first()
    )

    if existing:
        raise HTTPException(409, "Faculty invitation has already been created")

    faculty = (
        db.query(VerifiedFaculty)
        .filter(
            VerifiedFaculty.id == permission.faculty_id,
            VerifiedFaculty.is_active.is_(True),
        )
        .first()
    )

    if not faculty:
        raise HTTPException(400, "Assigned faculty is no longer verified")

    raw_token, token_hash, expires_at = generate_invitation_token()

    invitation = FacultyInvitation(
        permission_id=permission.id,
        faculty_id=faculty.id,
        recipient_email=faculty.email,
        token_hash=token_hash,
        expires_at=expires_at,
    )

    db.add(invitation)
    db.commit()

    EmailNotificationService.send_faculty_upload_request_notification(
        faculty_email=faculty.email,
        faculty_name=faculty.name,
        student_name=user.name,
        request_id=permission.id,
        raw_token=raw_token,
        title=permission.title,
        content_type=permission.content_type,
        description=permission.description or "",
    )

    return {"message": "Faculty invitation sent successfully"}


# --------------------------------------------------
# PUBLIC FACULTY PROPOSAL DETAILS
# NO LOGIN REQUIRED
# --------------------------------------------------

@router.get("/api/upload-permissions/public/faculty-proposals/{token}")
def get_public_faculty_proposal(
    token: str,
    db: Session = Depends(get_db),
):
    permission = get_public_invitation_permission(token, db)

    student = db.query(User).filter(User.id == permission.student_id).first()

    faculty = (
        db.query(VerifiedFaculty)
        .filter(VerifiedFaculty.id == permission.faculty_id)
        .first()
    )

    return {
        "id": permission.id,
        "title": permission.title,
        "content_type": permission.content_type,
        "format": permission.format,
        "description": permission.description,
        "status": permission.status,
        "student_name": student.name if student else "Student",
        "faculty_name": faculty.name if faculty else "Faculty",
        "faculty_email": faculty.email if faculty else None,
        "created_at": permission.created_at,
    }


# --------------------------------------------------
# PUBLIC FACULTY ACCEPT / REJECT
# NO LOGIN REQUIRED
# --------------------------------------------------

@router.post("/api/upload-permissions/public/faculty-proposals/{token}/decision")
def submit_public_faculty_decision(
    token: str,
    payload: FacultyDecisionRequest,
    db: Session = Depends(get_db),
):
    permission = get_public_invitation_permission(token, db)

    if payload.decision == PermissionStatus.REJECTED and not (
        payload.remarks and payload.remarks.strip()
    ):
        raise HTTPException(
            status_code=400,
            detail="Remarks are required when rejecting a proposal.",
        )

    now = datetime.now(timezone.utc)

    try:
        invitation_update = (
            db.query(FacultyInvitation)
            .filter(
                FacultyInvitation.permission_id == permission.id,
                FacultyInvitation.token_hash == hash_invitation_token(token),
                FacultyInvitation.used_at.is_(None),
            )
            .update(
                {FacultyInvitation.used_at: now},
                synchronize_session=False,
            )
        )

        if invitation_update != 1:
            db.rollback()
            raise HTTPException(404, "Invitation is invalid or already used")

        permission_update = (
            db.query(UploadPermission)
            .filter(
                UploadPermission.id == permission.id,
                UploadPermission.status == PermissionStatus.PENDING,
            )
            .update(
                {
                    UploadPermission.status: payload.decision,
                    UploadPermission.remarks: (
                        payload.remarks.strip() if payload.remarks else None
                    ),
                    UploadPermission.decision_timestamp: now,
                },
                synchronize_session=False,
            )
        )

        if permission_update != 1:
            db.rollback()
            raise HTTPException(409, "Proposal has already been decided")

        db.commit()
        db.refresh(permission)

        return {
            "message": "Faculty decision submitted successfully",
            "permission_id": permission.id,
            "status": permission.status,
            "remarks": permission.remarks,
            "decision_timestamp": permission.decision_timestamp,
        }

    except HTTPException:
        raise
    except Exception:
        db.rollback()
        raise
