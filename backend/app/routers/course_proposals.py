import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.auth_guards import CurrentUser, get_current_user, require_role
from app.database import get_db
from app.models.course_proposal import (
    CourseProposal,
    CourseProposalDocument,
    CourseProposalReview,
    CourseProposalVersion,
    ProposalReviewAction,
    ProposalStatus,
)
from app.models.upload_permission import PermissionStatus, UploadPermission, VerifiedFaculty
from app.models.user import User
from app.routers.proposal_documents import ALLOWED_FILES, MAX_FILE_SIZE, MAX_FILES, validate_file_signature
from app.schemas.course_proposal import (
    CourseProposalCreateRequest,
    CourseProposalResponse,
    CourseProposalUpdateRequest,
    CreatorStudioPermissionResponse,
    ProposalDocumentResponse,
    ProposalReviewDecisionRequest,
    ProposalReviewResponse,
    ProposalReviewerAssignRequest,
    ProposalVersionResponse,
)
from app.services.notification_service import EmailNotificationService
from app.services.storage_service import StorageService, sanitize_key_segment

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Course Proposals"])

EDITABLE_PROPOSAL_STATUSES = (
    ProposalStatus.DRAFT,
    ProposalStatus.PENDING,
    ProposalStatus.CHANGES_REQUESTED,
)


def _get_verified_faculty(db: Session, faculty_id: str) -> VerifiedFaculty:
    faculty = (
        db.query(VerifiedFaculty)
        .filter(
            VerifiedFaculty.id == faculty_id,
            VerifiedFaculty.is_active.is_(True),
        )
        .first()
    )
    if not faculty:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or unverified faculty reviewer selected.",
        )
    return faculty


def _get_proposal_or_404(db: Session, proposal_id: str) -> CourseProposal:
    proposal = db.query(CourseProposal).filter(CourseProposal.id == proposal_id).first()
    if not proposal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course proposal not found.",
        )
    return proposal


def _assert_proposal_viewer(proposal: CourseProposal, user: CurrentUser) -> None:
    if user.role == "admin":
        return
    if user.id in (proposal.student_id, proposal.faculty_id):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Access denied: You are not authorized to access this course proposal.",
    )


def _record_version_snapshot(db: Session, proposal: CourseProposal) -> CourseProposalVersion:
    snap = CourseProposalVersion(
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
    db.add(snap)
    return snap


def _notify_assigned_faculty(faculty: VerifiedFaculty, user: CurrentUser, proposal: CourseProposal) -> None:
    try:
        EmailNotificationService.send_faculty_proposal_review_notification(
            faculty_email=faculty.email,
            faculty_name=faculty.name,
            student_name=user.name,
            proposal_id=proposal.id,
            proposal_title=proposal.title,
            subject=proposal.subject,
            version_number=proposal.current_version,
        )
    except Exception as exc:
        logger.warning("Faculty proposal notification failed for %s: %s", proposal.id, type(exc).__name__)


def _notify_student_decision(
    db: Session,
    proposal: CourseProposal,
    decision: ProposalReviewAction,
    feedback: str,
) -> None:
    try:
        student = db.query(User).filter(User.id == proposal.student_id).first()
        if not student or not student.email:
            return
        EmailNotificationService.send_student_proposal_decision_notification(
            student_email=student.email,
            student_name=student.name,
            proposal_id=proposal.id,
            proposal_title=proposal.title,
            decision=decision.value,
            feedback=feedback,
        )
    except Exception as exc:
        logger.warning("Student proposal decision email failed for %s: %s", proposal.id, type(exc).__name__)


# --------------------------------------------------
# STUDENT PROPOSAL CREATION, SUBMISSION, LISTING & REVISION
# --------------------------------------------------


@router.post(
    "/api/course-proposals",
    response_model=CourseProposalResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_course_proposal(
    payload: CourseProposalCreateRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """Student creates a new course proposal draft."""
    assigned_faculty = None
    if payload.faculty_id:
        assigned_faculty = _get_verified_faculty(db, payload.faculty_id)
        if assigned_faculty.id == user.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot assign yourself as the faculty reviewer.",
            )

    proposal = CourseProposal(
        student_id=user.id,
        faculty_id=assigned_faculty.id if assigned_faculty else None,
        title=payload.title.strip(),
        description=payload.description.strip(),
        subject=payload.subject.strip(),
        objectives=payload.objectives.strip(),
        planned_content=payload.planned_content.strip(),
        content_format=payload.content_format.strip().lower(),
        sample_asset_id=payload.sample_asset_id,
        status=ProposalStatus.DRAFT,
        current_version=1,
    )
    db.add(proposal)
    db.flush()

    _record_version_snapshot(db, proposal)
    db.commit()
    db.refresh(proposal)
    return proposal


@router.get("/api/course-proposals/me", response_model=List[CourseProposalResponse])
def list_my_course_proposals(
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """List all course proposals submitted/drafted by the logged-in student."""
    return (
        db.query(CourseProposal)
        .filter(CourseProposal.student_id == user.id)
        .order_by(CourseProposal.updated_at.desc())
        .all()
    )


@router.get("/api/course-proposals/reviews/pending", response_model=List[CourseProposalResponse])
def list_pending_proposal_reviews(
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """Faculty views proposals awaiting their review; admin views all pending/under-review proposals."""
    if user.role not in ("faculty", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Requires faculty or admin role.",
        )

    query = db.query(CourseProposal).filter(
        CourseProposal.status.in_([ProposalStatus.PENDING, ProposalStatus.UNDER_REVIEW])
    )
    if user.role == "faculty":
        query = query.filter(
            (CourseProposal.faculty_id == user.id) | (CourseProposal.faculty_id.is_(None))
        )
    return query.order_by(CourseProposal.updated_at.desc()).all()


@router.get("/api/course-proposals/{id}", response_model=CourseProposalResponse)
def get_course_proposal_detail(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """Retrieve proposal details, documents, versions, and full review history."""
    proposal = _get_proposal_or_404(db, id)
    _assert_proposal_viewer(proposal, user)
    return proposal


@router.get("/api/course-proposals/{id}/versions", response_model=List[ProposalVersionResponse])
def list_course_proposal_versions(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """View immutable version history for a course proposal."""
    proposal = _get_proposal_or_404(db, id)
    _assert_proposal_viewer(proposal, user)
    return proposal.versions


@router.get("/api/course-proposals/{id}/reviews", response_model=List[ProposalReviewResponse])
def list_course_proposal_reviews(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """View faculty review history and feedback for a course proposal."""
    proposal = _get_proposal_or_404(db, id)
    _assert_proposal_viewer(proposal, user)
    return proposal.reviews


@router.patch("/api/course-proposals/{id}", response_model=CourseProposalResponse)
def update_course_proposal(
    id: str,
    payload: CourseProposalUpdateRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """Student updates an editable proposal (DRAFT, PENDING, or CHANGES_REQUESTED), preserving version history."""
    proposal = _get_proposal_or_404(db, id)
    if proposal.student_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this course proposal.",
        )

    if proposal.status not in EDITABLE_PROPOSAL_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Proposal cannot be edited while in '{proposal.status.value}' state.",
        )

    updates = payload.model_dump(exclude_unset=True)
    if "faculty_id" in updates and updates["faculty_id"] is not None:
        faculty = _get_verified_faculty(db, updates["faculty_id"])
        if faculty.id == user.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot assign yourself as the faculty reviewer.",
            )
        updates["faculty_id"] = faculty.id

    changed = False
    for field, value in updates.items():
        clean_val = value.strip() if isinstance(value, str) else value
        if field == "content_format" and isinstance(clean_val, str):
            clean_val = clean_val.lower()
        if getattr(proposal, field) != clean_val:
            setattr(proposal, field, clean_val)
            changed = True

    if changed:
        # Increment version only if the current version was already reviewed (e.g. first edit after CHANGES_REQUESTED)
        has_review_for_current = (
            db.query(CourseProposalReview)
            .filter(
                CourseProposalReview.proposal_id == proposal.id,
                CourseProposalReview.version_number == proposal.current_version,
            )
            .first()
            is not None
        )
        if proposal.status == ProposalStatus.CHANGES_REQUESTED and has_review_for_current:
            proposal.current_version += 1
            _record_version_snapshot(db, proposal)
        else:
            # Update current unsubmitted version snapshot in place
            current_snap = (
                db.query(CourseProposalVersion)
                .filter(
                    CourseProposalVersion.proposal_id == proposal.id,
                    CourseProposalVersion.version_number == proposal.current_version,
                )
                .first()
            )
            if current_snap:
                current_snap.title = proposal.title
                current_snap.description = proposal.description
                current_snap.subject = proposal.subject
                current_snap.objectives = proposal.objectives
                current_snap.planned_content = proposal.planned_content
                current_snap.content_format = proposal.content_format
                current_snap.sample_asset_id = proposal.sample_asset_id
        proposal.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(proposal)

    return proposal


def _submit_proposal_impl(
    id: str,
    db: Session,
    user: CurrentUser,
) -> CourseProposal:
    proposal = _get_proposal_or_404(db, id)
    if proposal.student_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this course proposal.",
        )

    if proposal.status not in EDITABLE_PROPOSAL_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot submit proposal in '{proposal.status.value}' state.",
        )

    if not proposal.faculty_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A verified faculty reviewer must be assigned before submitting a proposal for review.",
        )

    now = datetime.now(timezone.utc)
    assigned_faculty = _get_verified_faculty(db, proposal.faculty_id)
    proposal.status = ProposalStatus.UNDER_REVIEW
    proposal.submitted_at = now
    proposal.updated_at = now

    db.commit()
    db.refresh(proposal)

    if assigned_faculty:
        _notify_assigned_faculty(assigned_faculty, user, proposal)

    return proposal


@router.post("/api/course-proposals/{id}/submit", response_model=CourseProposalResponse)
def submit_course_proposal(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """Submit a draft or revised proposal for faculty review (transitions to UNDER_REVIEW)."""
    return _submit_proposal_impl(id=id, db=db, user=user)


@router.post("/api/course-proposals/{id}/resubmit", response_model=CourseProposalResponse)
def resubmit_course_proposal(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """Resubmit a revised proposal after CHANGES_REQUESTED."""
    return _submit_proposal_impl(id=id, db=db, user=user)


# --------------------------------------------------
# PROPOSAL DOCUMENT UPLOAD & AUTHORIZED RETRIEVAL
# --------------------------------------------------


@router.post(
    "/api/course-proposals/{id}/documents",
    response_model=List[ProposalDocumentResponse],
    status_code=status.HTTP_201_CREATED,
)
async def upload_course_proposal_documents(
    id: str,
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """Upload PDF, PPT, PPTX, or DOCX documents for a course proposal."""
    proposal = _get_proposal_or_404(db, id)
    if proposal.student_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Only the proposal owner can upload documents.",
        )

    if proposal.status not in EDITABLE_PROPOSAL_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Documents cannot be uploaded while proposal is '{proposal.status.value}'.",
        )

    if not files:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least one file is required.")

    existing_count = (
        db.query(CourseProposalDocument)
        .filter(CourseProposalDocument.proposal_id == proposal.id)
        .count()
    )
    if existing_count + len(files) > MAX_FILES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Maximum of {MAX_FILES} documents allowed per proposal.",
        )

    safe_student = sanitize_key_segment(user.id, "student_id")
    safe_proposal = sanitize_key_segment(proposal.id, "proposal_id")
    created_docs: List[CourseProposalDocument] = []

    for upload in files:
        raw_name = Path(upload.filename or "").name
        ext = Path(raw_name).suffix.lower()
        if ext not in ALLOWED_FILES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported file extension '{ext or '(none)'}'. Allowed: PDF, PPT, PPTX, DOCX.",
            )

        mime = (upload.content_type or "").lower()
        if mime not in ALLOWED_FILES[ext]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid MIME type '{mime}' for '{ext}' document.",
            )

        content = await upload.read()
        if not content:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded document cannot be empty.")
        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File '{raw_name}' exceeds maximum size of 30 MB.",
            )

        if not validate_file_signature(ext, content):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{raw_name}' failed content signature validation for '{ext}'.",
            )

        doc_id = str(uuid.uuid4())
        safe_name = sanitize_key_segment(raw_name, "file_name")
        storage_key = f"proposals/{safe_student}/{safe_proposal}/{doc_id}_{safe_name}"
        StorageService.write_object(storage_key=storage_key, content=content, max_bytes=MAX_FILE_SIZE)

        doc = CourseProposalDocument(
            id=doc_id,
            proposal_id=proposal.id,
            version_number=proposal.current_version,
            uploader_id=user.id,
            file_name=raw_name,
            mime_type=mime,
            file_size_bytes=len(content),
            storage_key=storage_key,
        )
        db.add(doc)
        created_docs.append(doc)

    db.commit()
    for doc in created_docs:
        db.refresh(doc)
    return created_docs


@router.get("/api/course-proposals/{id}/documents", response_model=List[ProposalDocumentResponse])
def list_course_proposal_documents(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """List documents attached to a proposal for authorized student, faculty reviewer, or admin."""
    proposal = _get_proposal_or_404(db, id)
    _assert_proposal_viewer(proposal, user)
    return proposal.documents


@router.get("/api/course-proposals/{id}/documents/{doc_id}/download")
def download_course_proposal_document(
    id: str,
    doc_id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """Authorized reviewer, student owner, or admin downloads a proposal document."""
    proposal = _get_proposal_or_404(db, id)
    _assert_proposal_viewer(proposal, user)

    doc = (
        db.query(CourseProposalDocument)
        .filter(
            CourseProposalDocument.id == doc_id,
            CourseProposalDocument.proposal_id == proposal.id,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proposal document not found.")

    content = StorageService.read_object(doc.storage_key)
    return Response(
        content=content,
        media_type=doc.mime_type,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(doc.file_name)}"
        },
    )


# --------------------------------------------------
# FACULTY REVIEWER ASSIGNMENT & REVIEW WORKFLOW
# --------------------------------------------------


@router.post("/api/course-proposals/{id}/assign-reviewer", response_model=CourseProposalResponse)
def assign_proposal_reviewer(
    id: str,
    payload: ProposalReviewerAssignRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """Assign a verified faculty reviewer (by admin, faculty, or student while editable) and send email."""
    proposal = _get_proposal_or_404(db, id)
    if user.role not in ("admin", "faculty") and not (
        user.role == "student" and proposal.student_id == user.id and proposal.status in EDITABLE_PROPOSAL_STATUSES
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Not authorized to assign a reviewer to this proposal.",
        )

    faculty = _get_verified_faculty(db, payload.faculty_id)
    if faculty.id == proposal.student_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Student cannot be assigned as reviewer for their own proposal.",
        )

    proposal.faculty_id = faculty.id
    if proposal.status in (ProposalStatus.PENDING, ProposalStatus.CHANGES_REQUESTED):
        proposal.status = ProposalStatus.UNDER_REVIEW
    proposal.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(proposal)

    _notify_assigned_faculty(faculty, user, proposal)
    return proposal


@router.get("/api/faculty/course-proposals", response_model=List[CourseProposalResponse])
def list_faculty_assigned_proposals(
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """Faculty views all proposals assigned to them; admin views all proposals."""
    if user.role not in ("faculty", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Requires faculty or admin role.",
        )

    query = db.query(CourseProposal)
    if user.role == "faculty":
        query = query.filter(
            (CourseProposal.faculty_id == user.id) | (CourseProposal.faculty_id.is_(None))
        )
    return query.order_by(CourseProposal.updated_at.desc()).all()


@router.get("/api/course-proposals/{id}/review", response_model=CourseProposalResponse)
def get_proposal_for_faculty_review(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """Faculty (assigned reviewer) or admin opens a proposal and supporting materials for review."""
    if user.role not in ("faculty", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Requires faculty or admin role.",
        )
    proposal = _get_proposal_or_404(db, id)
    if user.role == "faculty" and proposal.faculty_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You are not the assigned reviewer for this proposal.",
        )
    return proposal


def _review_proposal_impl(
    id: str,
    payload: ProposalReviewDecisionRequest,
    db: Session,
    user: CurrentUser,
) -> CourseProposal:
    if user.role not in ("faculty", "admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Requires faculty or admin role.",
        )

    proposal = _get_proposal_or_404(db, id)
    if user.role == "faculty" and proposal.faculty_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You are not the assigned reviewer for this proposal.",
        )

    if proposal.status not in (ProposalStatus.PENDING, ProposalStatus.UNDER_REVIEW):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot review proposal currently in '{proposal.status.value}' state.",
        )

    action = payload.resolved_action
    comment = payload.resolved_comment
    now = datetime.now(timezone.utc)

    review = CourseProposalReview(
        proposal_id=proposal.id,
        version_number=proposal.current_version,
        reviewer_id=user.id,
        action=action,
        comment=comment,
        rejection_reason=payload.rejection_reason,
    )
    db.add(review)

    feedback_parts = [p.strip() for p in (payload.rejection_reason, comment) if p and p.strip()]
    feedback_text = " | ".join(feedback_parts) if feedback_parts else ""
    proposal.latest_feedback = feedback_text or None
    proposal.reviewed_at = now

    if action == ProposalReviewAction.APPROVE:
        proposal.status = ProposalStatus.APPROVED
        if not proposal.linked_permission_id:
            perm = UploadPermission(
                student_id=proposal.student_id,
                faculty_id=proposal.faculty_id or user.id,
                title=proposal.title,
                content_type=proposal.subject,
                format=proposal.content_format or "mixed",
                description=proposal.description,
                consent_declared=True,
                consent_declared_at=now,
                status=PermissionStatus.APPROVED,
                remarks=comment or "Approved via Course Proposal review.",
                decision_timestamp=now,
            )
            db.add(perm)
            db.flush()
            proposal.linked_permission_id = perm.id
        else:
            existing_perm = (
                db.query(UploadPermission)
                .filter(UploadPermission.id == proposal.linked_permission_id)
                .first()
            )
            if existing_perm:
                existing_perm.status = PermissionStatus.APPROVED
                existing_perm.remarks = comment or existing_perm.remarks
                existing_perm.decision_timestamp = now

    elif action == ProposalReviewAction.REQUEST_CHANGES:
        proposal.status = ProposalStatus.CHANGES_REQUESTED
    elif action == ProposalReviewAction.REJECT:
        proposal.status = ProposalStatus.REJECTED

    proposal.updated_at = now
    db.commit()
    db.refresh(proposal)

    _notify_student_decision(db=db, proposal=proposal, decision=action, feedback=feedback_text)
    return proposal


@router.post("/api/course-proposals/{id}/review", response_model=CourseProposalResponse)
def review_course_proposal_canonical(
    id: str,
    payload: ProposalReviewDecisionRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """Faculty (assigned reviewer) or admin approves, rejects, or requests changes on a proposal."""
    return _review_proposal_impl(id=id, payload=payload, db=db, user=user)


@router.post("/api/faculty/course-proposals/{id}/review", response_model=CourseProposalResponse)
def review_course_proposal(
    id: str,
    payload: ProposalReviewDecisionRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    """Faculty review alias for course proposals."""
    return _review_proposal_impl(id=id, payload=payload, db=db, user=user)


# --------------------------------------------------
# COURSE-SPECIFIC CREATOR STUDIO PERMISSION CHECK
# --------------------------------------------------


@router.get("/api/course-proposals/{id}/creator-access", response_model=CreatorStudioPermissionResponse)
def check_creator_studio_access(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """Verify whether the student has Creator Studio unlocked for this specific course proposal."""
    proposal = _get_proposal_or_404(db, id)
    if proposal.student_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: This course proposal does not belong to you.",
        )

    linked_perm = None
    if proposal.linked_permission_id:
        linked_perm = (
            db.query(UploadPermission)
            .filter(UploadPermission.id == proposal.linked_permission_id)
            .first()
        )

    can_access = (
        proposal.status == ProposalStatus.APPROVED
        and linked_perm is not None
        and linked_perm.status == PermissionStatus.APPROVED
    )
    if not can_access:
        if proposal.status == ProposalStatus.APPROVED and (
            linked_perm is None or linked_perm.status != PermissionStatus.APPROVED
        ):
            msg = "Creator Studio locked: Linked upload permission is no longer approved."
        else:
            msg = f"Creator Studio locked: Proposal status is '{proposal.status.value}'."
    elif proposal.unlocked_course_id:
        msg = "Creator Studio unlocked for the linked course."
    else:
        msg = "Creator Studio unlocked. You may create the approved course."

    return CreatorStudioPermissionResponse(
        proposal_id=proposal.id,
        proposal_status=proposal.status,
        can_access_creator_studio=can_access,
        linked_permission_id=proposal.linked_permission_id,
        unlocked_course_id=proposal.unlocked_course_id,
        message=msg,
    )
