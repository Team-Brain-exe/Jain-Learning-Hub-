import logging
import mimetypes
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.core.auth_guards import get_current_user
from app.models.user import User
from app.models.course_proposal import (
    CourseProposal,
    CourseProposalVersion,
    CourseProposalReview,
    CourseProposalDocument,
)
from app.models.upload_permission import (
    VerifiedFaculty,
    UploadPermission,
    PermissionStatus,
)
from app.schemas.course_proposal import (
    CourseProposalCreate,
    CourseProposalUpdate,
    CourseProposalResponse,
    CourseProposalDocumentResponse,
    CourseProposalReviewRequest,
    CreatorStudioAccessResponse,
    CourseProposalLinkPermissionRequest,
)
from app.services.storage_service import StorageService
from app.services.notification_service import EmailNotificationService
from app.routers.proposal_documents import (
    ALLOWED_FILES,
    MAX_FILE_SIZE,
    MAX_FILES,
    validate_file_signature,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/course-proposals",
    tags=["Course Proposals"],
)

EDITABLE_STATUSES = {"DRAFT", "CHANGES_REQUESTED"}
REVIEWABLE_STATUSES = {"PENDING", "UNDER_REVIEW"}


class ReviewerAssignmentRequest(BaseModel):
    faculty_id: str = Field(..., min_length=1, max_length=36)


def now_utc():
    return datetime.now(timezone.utc)


def load_proposal(db: Session, proposal_id: str):
    return (
        db.query(CourseProposal)
        .options(
            selectinload(CourseProposal.documents),
            selectinload(CourseProposal.versions),
            selectinload(CourseProposal.reviews),
        )
        .filter(CourseProposal.id == proposal_id)
        .first()
    )


def require_student(user):
    if user.role != "student":
        raise HTTPException(403, "Only students can perform this action")


def require_admin(user):
    if user.role != "admin":
        raise HTTPException(403, "Administrator access required")


def require_proposal_access(proposal, user):
    if user.role == "admin":
        return

    if user.role == "student" and proposal.student_id == user.id:
        return

    if user.role == "faculty" and proposal.faculty_id == user.id:
        return

    raise HTTPException(403, "You do not have access to this proposal")


def validate_faculty(db: Session, faculty_id: str):
    faculty = (
        db.query(VerifiedFaculty)
        .filter(
            VerifiedFaculty.id == faculty_id,
            VerifiedFaculty.is_active.is_(True),
        )
        .first()
    )

    faculty_user = (
        db.query(User)
        .filter(User.id == faculty_id, User.role == "faculty")
        .first()
    )

    if not faculty or not faculty_user:
        raise HTTPException(400, "Selected faculty member is not verified and active")

    return faculty_user


def create_version(db: Session, proposal: CourseProposal):
    version = CourseProposalVersion(
        id=str(uuid.uuid4()),
        proposal_id=proposal.id,
        version_number=proposal.current_version,
        title=proposal.title,
        description=proposal.description,
        subject=proposal.subject,
        objectives=proposal.objectives,
        planned_content=proposal.planned_content,
        content_format=proposal.content_format,
        sample_asset_id=proposal.sample_asset_id,
    )
    db.add(version)
    return version


def ensure_initial_version(db: Session, proposal: CourseProposal):
    existing = (
        db.query(CourseProposalVersion)
        .filter(
            CourseProposalVersion.proposal_id == proposal.id,
            CourseProposalVersion.version_number == proposal.current_version,
        )
        .first()
    )
    if not existing:
        create_version(db, proposal)


def proposal_response(db: Session, proposal_id: str):
    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")
    return proposal


# Static reviewer queue route
@router.get("/reviews/pending", response_model=list[CourseProposalResponse])
def pending_proposals(
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.role not in ("faculty", "admin"):
        raise HTTPException(403, "Faculty or administrator access required")

    query = db.query(CourseProposal).filter(
        CourseProposal.status.in_(REVIEWABLE_STATUSES)
    )

    if user.role == "faculty":
        query = query.filter(CourseProposal.faculty_id == user.id)

    proposals = query.order_by(CourseProposal.submitted_at.asc()).all()
    return [proposal_response(db, item.id) for item in proposals]


@router.get(
    "/admin/assignment-queue",
    response_model=list[CourseProposalResponse],
)
def admin_assignment_queue(
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    require_admin(user)

    assignment_statuses = REVIEWABLE_STATUSES | EDITABLE_STATUSES
    proposals = (
        db.query(CourseProposal)
        .filter(CourseProposal.status.in_(assignment_statuses))
        .order_by(CourseProposal.created_at.asc())
        .all()
    )
    return [proposal_response(db, item.id) for item in proposals]


@router.post(
    "",
    response_model=CourseProposalResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_proposal(
    payload: CourseProposalCreate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    require_student(user)

    if payload.faculty_id:
        validate_faculty(db, payload.faculty_id)

    proposal = CourseProposal(
        id=str(uuid.uuid4()),
        student_id=user.id,
        faculty_id=payload.faculty_id,
        title=payload.title,
        description=payload.description,
        subject=payload.subject,
        objectives=payload.objectives,
        planned_content=payload.planned_content,
        content_format=payload.content_format,
        sample_asset_id=payload.sample_asset_id,
        status="DRAFT",
        current_version=1,
    )

    db.add(proposal)
    db.flush()
    create_version(db, proposal)
    db.commit()

    return proposal_response(db, proposal.id)


@router.get("/me", response_model=list[CourseProposalResponse])
def my_proposals(
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    require_student(user)

    proposals = (
        db.query(CourseProposal)
        .filter(CourseProposal.student_id == user.id)
        .order_by(CourseProposal.updated_at.desc())
        .all()
    )

    return [proposal_response(db, item.id) for item in proposals]


@router.post(
    "/{proposal_id}/assign-reviewer",
    response_model=CourseProposalResponse,
)
def assign_reviewer(
    proposal_id: str,
    payload: ReviewerAssignmentRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    require_admin(user)

    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    faculty = validate_faculty(db, payload.faculty_id)
    student = db.query(User).filter(User.id == proposal.student_id).first()

    if not student:
        raise HTTPException(404, "Proposal owner not found")

    proposal.faculty_id = faculty.id
    proposal.updated_at = now_utc()
    db.commit()

    try:
        EmailNotificationService.send_faculty_proposal_review_notification(
            faculty_email=faculty.email,
            faculty_name=faculty.name,
            student_name=student.name,
            proposal_id=proposal.id,
            proposal_title=proposal.title,
        )
    except Exception:
        logger.exception("Proposal reviewer notification failed: %s", proposal.id)

    return proposal_response(db, proposal.id)


@router.get("/{proposal_id}", response_model=CourseProposalResponse)
def get_proposal(
    proposal_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    require_proposal_access(proposal, user)
    return proposal


@router.patch("/{proposal_id}", response_model=CourseProposalResponse)
def update_proposal(
    proposal_id: str,
    payload: CourseProposalUpdate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    require_student(user)

    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    if proposal.student_id != user.id:
        raise HTTPException(403, "You do not own this proposal")

    if proposal.status not in EDITABLE_STATUSES:
        raise HTTPException(400, "This proposal cannot be edited in its current status")

    changes = payload.model_dump(exclude_unset=True)

    if "faculty_id" in changes and changes["faculty_id"]:
        validate_faculty(db, changes["faculty_id"])

    changed = False
    for key, value in changes.items():
        if getattr(proposal, key) != value:
            setattr(proposal, key, value)
            changed = True

    if changed:
        if proposal.status == "CHANGES_REQUESTED":
            proposal.current_version += 1
            create_version(db, proposal)

        proposal.updated_at = now_utc()

    db.commit()
    return proposal_response(db, proposal.id)


@router.post("/{proposal_id}/submit", response_model=CourseProposalResponse)
def submit_proposal(
    proposal_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    require_student(user)

    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    if proposal.student_id != user.id:
        raise HTTPException(403, "You do not own this proposal")

    if proposal.status != "DRAFT":
        raise HTTPException(400, "Only draft proposals can be submitted")

    ensure_initial_version(db, proposal)

    if not proposal.faculty_id:
        raise HTTPException(400, "A faculty reviewer must be assigned before submission")

    proposal.status = "UNDER_REVIEW"
    proposal.submitted_at = now_utc()
    proposal.reviewed_at = None
    proposal.updated_at = now_utc()
    db.commit()

    try:
        faculty = db.query(User).filter(User.id == proposal.faculty_id).first()
        student = db.query(User).filter(User.id == proposal.student_id).first()
        if faculty and student:
            EmailNotificationService.send_faculty_proposal_review_notification(
                faculty_email=faculty.email,
                faculty_name=faculty.name,
                student_name=student.name,
                proposal_id=proposal.id,
                proposal_title=proposal.title,
            )
    except Exception:
        logger.exception("Proposal submission notification failed: %s", proposal.id)

    return proposal_response(db, proposal.id)


@router.post("/{proposal_id}/resubmit", response_model=CourseProposalResponse)
def resubmit_proposal(
    proposal_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    require_student(user)

    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    if proposal.student_id != user.id:
        raise HTTPException(403, "You do not own this proposal")

    if proposal.status != "CHANGES_REQUESTED":
        raise HTTPException(400, "Only proposals requiring changes can be resubmitted")

    if not proposal.faculty_id:
        raise HTTPException(400, "A faculty reviewer must be assigned before resubmission")

    ensure_initial_version(db, proposal)
    proposal.status = "UNDER_REVIEW"
    proposal.submitted_at = now_utc()
    proposal.reviewed_at = None
    proposal.updated_at = now_utc()
    db.commit()

    try:
        faculty = db.query(User).filter(User.id == proposal.faculty_id).first()
        student = db.query(User).filter(User.id == proposal.student_id).first()
        if faculty and student:
            EmailNotificationService.send_faculty_proposal_review_notification(
                faculty_email=faculty.email,
                faculty_name=faculty.name,
                student_name=student.name,
                proposal_id=proposal.id,
                proposal_title=proposal.title,
            )
    except Exception:
        logger.exception("Proposal resubmission notification failed: %s", proposal.id)

    return proposal_response(db, proposal.id)


@router.post("/{proposal_id}/review", response_model=CourseProposalResponse)
def review_proposal(
    proposal_id: str,
    payload: CourseProposalReviewRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.role not in ("faculty", "admin"):
        raise HTTPException(403, "Faculty or administrator access required")

    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    if user.role == "faculty" and proposal.faculty_id != user.id:
        raise HTTPException(403, "This proposal is not assigned to you")

    if proposal.status not in REVIEWABLE_STATUSES:
        raise HTTPException(400, "This proposal is not awaiting review")

    if payload.action == "reject" and not (
        payload.rejection_reason or payload.comment
    ):
        raise HTTPException(422, "A rejection reason is required")

    review = CourseProposalReview(
        id=str(uuid.uuid4()),
        proposal_id=proposal.id,
        version_number=proposal.current_version,
        reviewer_id=user.id,
        action=payload.action,
        comment=payload.comment,
        rejection_reason=payload.rejection_reason,
    )
    db.add(review)

    if payload.action == "approve":
        proposal.status = "APPROVED"
    elif payload.action == "reject":
        proposal.status = "REJECTED"
    else:
        proposal.status = "CHANGES_REQUESTED"

    proposal.latest_feedback = (
        payload.rejection_reason or payload.comment
    )
    proposal.reviewed_at = now_utc()
    proposal.updated_at = now_utc()

    student = db.query(User).filter(User.id == proposal.student_id).first()
    student_email = student.email if student else None
    student_name = student.name if student else "Student"
    proposal_title = proposal.title
    feedback = proposal.latest_feedback or ""

    db.commit()

    if student_email:
        try:
            EmailNotificationService.send_student_proposal_decision_notification(
                student_email=student_email,
                student_name=student_name,
                proposal_id=proposal.id,
                proposal_title=proposal_title,
                decision=payload.action,
                feedback=feedback,
            )
        except Exception:
            logger.exception(
                "Could not send proposal decision notification: proposal_id=%s",
                proposal.id,
            )

    return proposal_response(db, proposal.id)

@router.get("/{proposal_id}/versions")
def list_proposal_versions(
    proposal_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")
    require_proposal_access(proposal, user)
    return proposal.versions


@router.get("/{proposal_id}/reviews")
def list_proposal_reviews(
    proposal_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")
    require_proposal_access(proposal, user)
    return proposal.reviews


@router.get("/{proposal_id}/review", response_model=CourseProposalResponse)
def faculty_proposal_detail(
    proposal_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.role not in ("faculty", "admin"):
        raise HTTPException(403, "Faculty or administrator access required")

    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    require_proposal_access(proposal, user)
    return proposal


@router.get(
    "/{proposal_id}/creator-access",
    response_model=CreatorStudioAccessResponse,
)
def creator_access(
    proposal_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    require_proposal_access(proposal, user)

    allowed = False
    message = "Creator Studio access is locked."

    if proposal.status == "APPROVED" and proposal.linked_permission_id:
        permission = (
            db.query(UploadPermission)
            .filter(UploadPermission.id == proposal.linked_permission_id)
            .first()
        )

        if (
            permission
            and permission.student_id == proposal.student_id
            and permission.status == PermissionStatus.APPROVED
            and permission.consent_declared
            and (
                not proposal.faculty_id
                or permission.faculty_id == proposal.faculty_id
            )
        ):
            allowed = user.id == proposal.student_id
            message = (
                "Creator Studio access is available."
                if allowed
                else "Only the proposal owner can access Creator Studio."
            )

    return CreatorStudioAccessResponse(
        proposal_id=proposal.id,
        proposal_status=proposal.status,
        can_access_creator_studio=allowed,
        linked_permission_id=proposal.linked_permission_id,
        unlocked_course_id=proposal.unlocked_course_id,
        message=message,
    )


@router.post(
    "/{proposal_id}/link-permission",
    response_model=CourseProposalResponse,
)
def link_approved_permission(
    proposal_id: str,
    payload: CourseProposalLinkPermissionRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):


    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    if user.role != "admin" and user.id != proposal.student_id:
        raise HTTPException(403, "Only the proposal owner or an administrator can link a permission")

    if proposal.status != "APPROVED":
        raise HTTPException(409, "Only approved proposals can link a permission")

    permission = (
        db.query(UploadPermission)
        .filter(UploadPermission.id == payload.permission_id)
        .first()
    )

    if not permission:
        raise HTTPException(404, "Upload permission not found")

    if permission.student_id != proposal.student_id:
        raise HTTPException(403, "Permission belongs to another student")

    if permission.status != PermissionStatus.APPROVED or not permission.consent_declared:
        raise HTTPException(409, "An approved permission with declared consent is required")

    if proposal.faculty_id and permission.faculty_id != proposal.faculty_id:
        raise HTTPException(409, "Permission faculty does not match the proposal reviewer")

    if proposal.linked_permission_id and proposal.linked_permission_id != permission.id:
        raise HTTPException(409, "A different permission is already linked")

    already_linked = (
        db.query(CourseProposal)
        .filter(
            CourseProposal.linked_permission_id == permission.id,
            CourseProposal.id != proposal.id,
        )
        .first()
    )
    if already_linked:
        raise HTTPException(409, "This permission is already linked to another proposal")

    proposal.linked_permission_id = permission.id
    proposal.updated_at = now_utc()
    db.commit()

    return proposal_response(db, proposal.id)


# --------------------------------------------------
# COURSE PROPOSAL DOCUMENTS
# --------------------------------------------------

@router.post(
    "/{proposal_id}/documents",
    status_code=status.HTTP_201_CREATED,
    response_model=list[CourseProposalDocumentResponse],
)
async def upload_documents(
    proposal_id: str,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    require_student(user)

    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")
    if proposal.student_id != user.id:
        raise HTTPException(403, "You do not own this proposal")
    if proposal.status not in EDITABLE_STATUSES:
        raise HTTPException(400, "Documents cannot be uploaded in this proposal status")

    existing_count = (
        db.query(CourseProposalDocument)
        .filter(CourseProposalDocument.proposal_id == proposal.id)
        .count()
    )
    if not files or existing_count + len(files) > MAX_FILES:
        raise HTTPException(400, "A proposal can contain a maximum of 5 documents")

    saved_keys = []
    records = []

    try:
        for uploaded in files:
            filename = uploaded.filename or ""
            if (
                not filename or len(filename) > 255
                or "/" in filename or "\\" in filename or ".." in filename
                or any(ord(char) < 32 or ord(char) == 127 for char in filename)
            ):
                raise HTTPException(400, "Invalid filename")

            extension = Path(filename).suffix.lower()
            mime = uploaded.content_type or ""
            if extension not in ALLOWED_FILES:
                raise HTTPException(400, f"Unsupported file: {filename}")
            if mime not in ALLOWED_FILES[extension]:
                raise HTTPException(400, f"Invalid file type: {filename}")

            content = await uploaded.read(MAX_FILE_SIZE + 1)
            if not content:
                raise HTTPException(400, f"Empty file: {filename}")
            if len(content) > MAX_FILE_SIZE:
                raise HTTPException(413, f"File exceeds 30 MB: {filename}")
            if not validate_file_signature(extension, content):
                raise HTTPException(400, f"File signature is invalid: {filename}")

            document_id = str(uuid.uuid4())
            storage_key = f"course-proposals/{proposal.id}/{document_id}{extension}"
            StorageService.write_object(storage_key, content, MAX_FILE_SIZE)
            saved_keys.append(storage_key)

            records.append(
                CourseProposalDocument(
                    id=document_id,
                    proposal_id=proposal.id,
                    version_number=proposal.current_version,
                    uploader_id=user.id,
                    file_name=Path(filename).name,
                    mime_type=mime,
                    file_size_bytes=len(content),
                    storage_key=storage_key,
                )
            )

        db.add_all(records)
        db.commit()
        return [CourseProposalDocumentResponse.model_validate(item) for item in records]

    except HTTPException:
        for key in saved_keys:
            try:
                stored_path = StorageService.resolve_local_path(key)
                if stored_path.exists():
                    stored_path.unlink()
            except Exception:
                logger.exception("Failed to clean up proposal document: %s", key)
        raise
    except Exception:
        db.rollback()
        for key in saved_keys:
            try:
                stored_path = StorageService.resolve_local_path(key)
                if stored_path.exists():
                    stored_path.unlink()
            except Exception:
                logger.exception("Failed to clean up proposal document: %s", key)
        raise

@router.get(
    "/{proposal_id}/documents",
    response_model=list[CourseProposalDocumentResponse],
)
def list_documents(
    proposal_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    require_proposal_access(proposal, user)
    return proposal.documents


@router.get("/{proposal_id}/documents/{doc_id}/download")
def download_document(
    proposal_id: str,
    doc_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    proposal = load_proposal(db, proposal_id)
    if not proposal:
        raise HTTPException(404, "Course proposal not found")

    require_proposal_access(proposal, user)

    document = (
        db.query(CourseProposalDocument)
        .filter(
            CourseProposalDocument.id == doc_id,
            CourseProposalDocument.proposal_id == proposal.id,
        )
        .first()
    )

    if not document:
        raise HTTPException(404, "Proposal document not found")

    content = StorageService.read_object(document.storage_key)

    return Response(
        content=content,
        media_type=document.mime_type,
        headers={
            "Content-Disposition": (
                'attachment; filename="proposal"; '
                f"filename*=UTF-8''{quote(document.file_name, safe='')}"
            ),
            "X-Content-Type-Options": "nosniff",
        },
    )



faculty_router = APIRouter(
    prefix="/api/faculty",
    tags=["Faculty Course Proposals"],
)


@faculty_router.get(
    "/course-proposals",
    response_model=list[CourseProposalResponse],
)
def faculty_course_proposals(
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.role != "faculty":
        raise HTTPException(403, "Faculty access required")

    return (
        db.query(CourseProposal)
        .options(
            selectinload(CourseProposal.documents),
            selectinload(CourseProposal.versions),
            selectinload(CourseProposal.reviews),
        )
        .filter(CourseProposal.faculty_id == user.id)
        .order_by(CourseProposal.updated_at.desc())
        .all()
    )


