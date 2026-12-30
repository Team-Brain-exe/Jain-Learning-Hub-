
import re
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, aliased
from sqlalchemy import func

from app.database import get_db
from app.models.user import User
from app.models.upload_permission import VerifiedFaculty, UploadPermission, PermissionStatus
from app.models.course_proposal import CourseProposal
from app.models.course import (
    Course,
    Module,
    Lesson,
    MediaAsset,
    CourseLifecycleStatus,
    UploadSessionStatus,
)
from app.models.ai_review import AIReviewJob
from app.models.lesson_version import LessonVersion
from app.services.lesson_service import is_visible
from app.schemas.course import (
    CourseCreateRequest,
    CourseUpdateRequest,
    CourseResponse,
    AdminCourseReviewQueueItem,
    AdminReviewerAssignmentRequest,
    AdminReviewerAssignmentResponse,
)
from app.schemas.ai_review import (
    CourseSubmissionResponse,
    CourseSubmissionRequest,
    FacultyPublicationDecisionRequest,
    FacultyCourseReviewDetail,
)
from app.services.ai_review_service import AIReviewService
from app.services.notification_service import EmailNotificationService
from app.core.auth_guards import (
    get_current_user,
    require_role,
    CurrentUser,
    verify_approved_upload_permission,
)


router = APIRouter(prefix="/api/courses", tags=["Courses"])


def slugify(title: str) -> str:
    cleaned = re.sub(r"[^\w\s-]", "", title.lower())
    base_slug = re.sub(r"[\s_-]+", "-", cleaned).strip("-")
    return f"{base_slug}-{uuid.uuid4().hex[:6]}"


@router.get("", response_model=List[CourseResponse])
def list_courses(
    category: str = None,
    db: Session = Depends(get_db)
):
    """
    Public course catalog.
    Only PUBLISHED courses are visible to learners.
    """
    query = db.query(Course).filter(
        (Course.status == CourseLifecycleStatus.PUBLISHED)
        | Course.modules.any(Module.lessons.any(
            Lesson.versions.any(LessonVersion.is_live.is_(True))))
    )

    if category:
        query = query.filter(Course.category == category)

    return [_learner_view(c) for c in query.order_by(Course.created_at.desc()).all()]


@router.get("/me", response_model=List[CourseResponse])
def list_my_created_courses(
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """
    List all courses created by the currently logged-in student
    across all lifecycle statuses.
    """
    return (
        db.query(Course)
        .filter(Course.creator_id == user.id)
        .order_by(Course.updated_at.desc())
        .all()
    )


def _learner_view(course: Course) -> CourseResponse:
    """Drop lessons that are not published."""
    data = CourseResponse.model_validate(course)
    shown = {l.id for m in course.modules for l in m.lessons if is_visible(l, course)}
    for module in data.modules:
        module.lessons = [l for l in module.lessons if l.id in shown]
    return data


def _attach_validated_modules(
    db: Session,
    course: Course,
    modules_data: list,
    user_id: str,
) -> None:
    """Validate referenced media assets and attach modules/lessons."""

    for m_idx, m_data in enumerate(modules_data):
        mod = Module(
            title=m_data.title,
            description=m_data.description,
            order_index=m_data.order_index or m_idx,
        )

        for l_idx, l_data in enumerate(m_data.lessons):
            if l_data.media_asset_id:
                asset = (
                    db.query(MediaAsset)
                    .filter(MediaAsset.id == l_data.media_asset_id)
                    .first()
                )

                if not asset:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"Referenced media asset '{l_data.media_asset_id}' not found.",
                    )

                if asset.uploader_id != user_id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Access denied: You cannot attach another user's media asset.",
                    )

                if asset.upload_status != UploadSessionStatus.FINALIZED:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Referenced media asset must be finalized before attaching to a course.",
                    )

                if asset.permission_id != course.permission_id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Media asset permission mismatch.",
                    )

                if asset.course_id is not None and asset.course_id != course.id:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Media asset already belongs to a course.",
                    )

                asset.course = course

            lesson = Lesson(
                title=l_data.title,
                content=l_data.content,
                duration_minutes=l_data.duration_minutes,
                order_index=l_data.order_index or l_idx,
                media_asset_id=l_data.media_asset_id,
            )

            mod.lessons.append(lesson)

        course.modules.append(mod)


@router.post(
    "",
    response_model=CourseResponse,
    status_code=status.HTTP_201_CREATED
)
def create_course(
    payload: CourseCreateRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student"))
):
    """
    Create a course draft using either:
    1. An existing approved upload permission.
    2. An approved course proposal with a linked approved consent permission.
    """
    from app.models.course_proposal import CourseProposal, ProposalStatus

    linked_proposal = None
    if payload.proposal_id:
        linked_proposal = (
            db.query(CourseProposal)
            .filter(CourseProposal.id == payload.proposal_id)
            .with_for_update()
            .first()
        )
        if not linked_proposal:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Course proposal not found.",
            )
        if linked_proposal.student_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This course proposal does not belong to you.",
            )
        if linked_proposal.status != ProposalStatus.APPROVED or not linked_proposal.linked_permission_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Course proposal has not been approved for Creator Studio access.",
            )
        if linked_proposal.unlocked_course_id is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This approved course proposal is already linked to a course.",
            )
        if payload.permission_id and payload.permission_id != linked_proposal.linked_permission_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="permission_id does not match the permission linked to proposal_id.",
            )
        effective_permission_id = linked_proposal.linked_permission_id
    else:
        effective_permission_id = payload.permission_id
        linked_proposal = (
            db.query(CourseProposal)
            .filter(CourseProposal.linked_permission_id == effective_permission_id)
            .with_for_update()
            .first()
        )
        if linked_proposal and linked_proposal.unlocked_course_id is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This approved course proposal is already linked to a course.",
            )

    permission = verify_approved_upload_permission(
        db=db,
        student_id=user.id,
        permission_id=effective_permission_id,
    )

    if linked_proposal and (
        not permission.consent_declared
        or permission.faculty_id != linked_proposal.faculty_id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "The linked upload permission must include declared consent "
                "and match the proposal's faculty reviewer."
            ),
        )

    course = Course(
        creator_id=user.id,
        permission_id=permission.id,
        title=payload.title,
        slug=slugify(payload.title),
        description=payload.description,
        category=payload.category,
        level=payload.level,
        thumbnail_url=payload.thumbnail_url,
        status=CourseLifecycleStatus.DRAFT,
        faculty_reviewer_id=permission.faculty_id,
    )

    try:
        _attach_validated_modules(
            db=db,
            course=course,
            modules_data=payload.modules,
            user_id=user.id,
        )

        db.add(course)
        db.flush()

        if linked_proposal:
            # Atomic compare-and-set prevents concurrent requests from unlocking two courses for one proposal.
            updated_rows = (
                db.query(CourseProposal)
                .filter(
                    CourseProposal.id == linked_proposal.id,
                    CourseProposal.unlocked_course_id.is_(None),
                )
                .update(
                    {CourseProposal.unlocked_course_id: course.id},
                    synchronize_session=False,
                )
            )
            if updated_rows == 0:
                db.rollback()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This approved course proposal is already linked to a course.",
                )

        db.commit()
        db.refresh(course)

    except Exception:
        db.rollback()
        raise

    return course


# ----------------- ADMIN COURSE REVIEW APIs -----------------

ADMIN_REVIEW_STATUSES = (
    CourseLifecycleStatus.SUBMITTED,
    CourseLifecycleStatus.AI_PROCESSING,
    CourseLifecycleStatus.FACULTY_REVIEW,
)


@router.get(
    "/admin/review-queue",
    response_model=List[AdminCourseReviewQueueItem],
)
def admin_course_review_queue(
    course_status: Optional[CourseLifecycleStatus] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Return courses awaiting or undergoing faculty review. Admin only."""

    creator = aliased(User)
    reviewer = aliased(User)

    query = (
        db.query(Course, creator, reviewer)
        .outerjoin(creator, creator.id == Course.creator_id)
        .outerjoin(reviewer, reviewer.id == Course.faculty_reviewer_id)
    )

    if course_status is not None:
        if course_status not in ADMIN_REVIEW_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Queue status must be SUBMITTED, AI_PROCESSING, or FACULTY_REVIEW.",
            )
        query = query.filter(Course.status == course_status)
    else:
        query = query.filter(Course.status.in_(ADMIN_REVIEW_STATUSES))

    rows = query.order_by(Course.updated_at.desc(), Course.created_at.desc()).all()

    return [
        AdminCourseReviewQueueItem(
            id=course.id,
            title=course.title,
            slug=course.slug,
            category=course.category,
            status=course.status,
            creator_id=course.creator_id,
            creator_name=creator_user.name if creator_user else None,
            creator_email=creator_user.email if creator_user else None,
            created_at=course.created_at,
            updated_at=course.updated_at,
            faculty_reviewer_id=course.faculty_reviewer_id,
            faculty_reviewer_name=reviewer_user.name if reviewer_user else None,
            faculty_reviewer_email=reviewer_user.email if reviewer_user else None,
            review_remarks=course.review_remarks,
        )
        for course, creator_user, reviewer_user in rows
    ]


@router.patch(
    "/admin/{course_id}/reviewer",
    response_model=AdminReviewerAssignmentResponse,
)
def admin_assign_course_reviewer(
    course_id: str,
    payload: AdminReviewerAssignmentRequest,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(require_role("admin")),
):
    """Assign or reassign an eligible verified faculty reviewer. Admin only."""

    course = db.query(Course).filter(Course.id == course_id).first()

    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found.",
        )

    if course.status not in ADMIN_REVIEW_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Reviewer assignment is not allowed while course status is {course.status.value}.",
        )

    reviewer_id = payload.reviewer_id.strip()

    if not reviewer_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Reviewer ID cannot be empty.",
        )

    if reviewer_id == course.creator_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A course creator cannot review their own course.",
        )

    reviewer = (
        db.query(User)
        .filter(
            User.id == reviewer_id,
            User.role == "faculty",
            User.is_active.is_(True),
        )
        .first()
    )

    if not reviewer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reviewer must be an active faculty account.",
        )

    verified_reviewer = (
        db.query(VerifiedFaculty)
        .filter(
            VerifiedFaculty.id == reviewer.id,
            VerifiedFaculty.is_active.is_(True),
            func.lower(VerifiedFaculty.email) == func.lower(reviewer.email),
        )
        .first()
    )

    if not verified_reviewer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reviewer must have an active verified faculty directory entry matching their account.",
        )

    # Idempotent: do not update timestamps or send duplicate notifications.
    if course.faculty_reviewer_id == reviewer.id:
        return AdminReviewerAssignmentResponse(
            course_id=course.id,
            status=course.status,
            reviewer_id=reviewer.id,
            reviewer_name=reviewer.name,
            reviewer_email=reviewer.email,
            changed=False,
        )

    # Atomically verify the lifecycle state and previous reviewer before updating.
    previous_reviewer_id = course.faculty_reviewer_id
    updated_rows = (
        db.query(Course)
        .filter(
            Course.id == course.id,
            Course.status.in_(ADMIN_REVIEW_STATUSES),
            Course.faculty_reviewer_id == previous_reviewer_id,
        )
        .update(
            {Course.faculty_reviewer_id: reviewer.id},
            synchronize_session=False,
        )
    )

    if updated_rows != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail='Course lifecycle or reviewer assignment changed. Refresh and try again.',
        )


    try:
        db.commit()
        db.refresh(course)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Reviewer assignment could not be saved. Refresh and try again.",
        )

    # Notify through the shared, duplicate-protected notification service.
    if course.status == CourseLifecycleStatus.FACULTY_REVIEW:
        EmailNotificationService.notify_assigned_course_reviewer(
            db=db,
            course=course,
            student_message=course.review_remarks or "",
        )

    return AdminReviewerAssignmentResponse(
        course_id=course.id,
        status=course.status,
        reviewer_id=reviewer.id,
        reviewer_name=reviewer.name,
        reviewer_email=reviewer.email,
        changed=True,
    )

@router.get("/{id}", response_model=CourseResponse)
def get_course_detail(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user)
):
    """
    Published courses are accessible to all authenticated users.
    Unpublished courses are accessible only to their creator,
    assigned faculty reviewer, or admin.
    """

    course = db.query(Course).filter(Course.id == id).first()

    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found."
        )

    privileged = user.id in (course.creator_id, course.faculty_reviewer_id) or user.role == "admin"
    if privileged:
        return course

    view = _learner_view(course)
    if course.status != CourseLifecycleStatus.PUBLISHED and not any(m.lessons for m in view.modules):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: This course is not published and can only be viewed by its creator or reviewer."
        )

    return view


@router.patch("/{id}", response_model=CourseResponse)
def update_course(
    id: str,
    payload: CourseUpdateRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student"))
):
    """
    Creator edits a course draft.
    Editing is restricted while the course is under review
    or after publication.
    """

    course = db.query(Course).filter(Course.id == id).first()

    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found."
        )

    if course.creator_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this course."
        )

    verify_approved_upload_permission(
        db=db,
        student_id=user.id,
        permission_id=course.permission_id
    )

    if course.status in [
        CourseLifecycleStatus.AI_PROCESSING,
        CourseLifecycleStatus.FACULTY_REVIEW,
        CourseLifecycleStatus.APPROVED,
        CourseLifecycleStatus.PUBLISHED,
    ]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Course cannot be edited while in '{course.status}' state."
        )

    update_data = payload.model_dump(exclude_unset=True)
    modules_payload = update_data.pop("modules", None)

    for field, val in update_data.items():
        setattr(course, field, val)

    if modules_payload is not None:
        if any(l.versions for m in course.modules for l in m.lessons):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This course has versioned lessons. Use the module and lesson APIs.",
            )
        course.modules.clear()
        db.flush()

        _attach_validated_modules(
            db=db,
            course=course,
            modules_data=payload.modules or [],
            user_id=user.id,
        )

    db.commit()
    db.refresh(course)

    return course


# ---------------- SUBMISSION & FACULTY REVIEW ----------------


@router.post("/{id}/submit", response_model=CourseSubmissionResponse)
def submit_course_for_review(
    id: str,
    payload: CourseSubmissionRequest = None,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student"))
):
    """
    Student submits a course draft for review.

    Lifecycle:
    DRAFT -> SUBMITTED -> AI_PROCESSING -> FACULTY_REVIEW
    """

    course = db.query(Course).filter(Course.id == id).first()

    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found."
        )

    if course.creator_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this course."
        )

    if course.status not in [
        CourseLifecycleStatus.DRAFT,
        CourseLifecycleStatus.REVISION_REQUESTED
    ]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot submit course currently in '{course.status}' state."
        )

    verify_approved_upload_permission(
        db=db,
        student_id=user.id,
        permission_id=course.permission_id
    )

    faculty_query = db.query(User).filter(
        User.role == "faculty",
        User.is_active.is_(True),
    )

    if payload is not None:
        faculty = faculty_query.filter(
            func.lower(User.email) == payload.faculty_email.strip().lower()
        ).first()
    else:
        faculty = faculty_query.filter(
            User.id == course.faculty_reviewer_id
        ).first()

    if not faculty:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active faculty account found for this email."
        )

    if faculty.id == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot review your own course."
        )

    student = db.query(User).filter(User.id == user.id).first()

    if not student:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student account not found."
        )

    course.faculty_reviewer_id = faculty.id
    course.status = CourseLifecycleStatus.SUBMITTED

    db.commit()

    job = AIReviewService.trigger_ai_review(
        db=db,
        course=course,
        student_message=payload.student_message if payload else "",
    )

    db.refresh(course)

    submission_message = (
        "Course submitted. AI verification is in progress."
    )

    if course.status == CourseLifecycleStatus.FACULTY_REVIEW:
        submission_message = (
            "Course submitted for faculty review. "
            "Reviewer notification is handled by the notification service."
        )

    return CourseSubmissionResponse(
        course_id=course.id,
        status=course.status,
        ai_job_id=job.id,
        message=submission_message,
    )


@router.post("/{id}/resubmit", response_model=CourseSubmissionResponse)
def resubmit_revised_course(
    id: str,
    payload: CourseSubmissionRequest = None,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student")),
):
    """
    Student resubmits a revised or rejected course.
    AI verification runs again before faculty review.
    """

    course = db.query(Course).filter(Course.id == id).first()

    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found."
        )

    if course.creator_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this course."
        )

    if course.status not in [
        CourseLifecycleStatus.DRAFT,
        CourseLifecycleStatus.REVISION_REQUESTED,
        CourseLifecycleStatus.REJECTED,
    ]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot resubmit course currently in '{course.status}' state."
        )

    if course.status == CourseLifecycleStatus.REJECTED:
        course.status = CourseLifecycleStatus.REVISION_REQUESTED
        db.flush()

    return submit_course_for_review(
        id=id,
        payload=payload,
        db=db,
        user=user
    )


# ---------------- FACULTY REVIEW ----------------


@router.get(
    "/faculty/reviews",
    response_model=List[CourseResponse],
    tags=["Faculty Review"]
)
def list_faculty_course_reviews(
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("faculty"))
):
    """List courses awaiting review by the assigned faculty member."""

    return (
        db.query(Course)
        .filter(
            Course.faculty_reviewer_id == user.id,
            Course.status.in_([
                CourseLifecycleStatus.FACULTY_REVIEW,
                CourseLifecycleStatus.SUBMITTED
            ])
        )
        .order_by(Course.updated_at.desc())
        .all()
    )


@router.get(
    "/faculty/reviews/{id}",
    response_model=FacultyCourseReviewDetail,
    tags=["Faculty Review"]
)
def get_faculty_course_review_detail(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("faculty"))
):
    """Faculty inspects course contents and AI review findings."""

    course = db.query(Course).filter(Course.id == id).first()

    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found."
        )

    if course.faculty_reviewer_id != user.id and user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You are not assigned to review this course."
        )

    latest_job = (
        db.query(AIReviewJob)
        .filter(AIReviewJob.course_id == course.id)
        .order_by(AIReviewJob.created_at.desc())
        .first()
    )

    return FacultyCourseReviewDetail(
        course_id=course.id,
        title=course.title,
        creator_id=course.creator_id,
        status=course.status,
        created_at=course.created_at,
        latest_ai_job=latest_job
    )


@router.post(
    "/faculty/reviews/{id}/decision",
    response_model=CourseResponse,
    tags=["Faculty Review"]
)
def submit_faculty_publication_decision(
    id: str,
    payload: FacultyPublicationDecisionRequest,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("faculty"))
):
    """
    Faculty makes the final review decision after evaluating AI findings.

    Supported decisions:
      - APPROVE -> transitions course to APPROVED (student must publish separately)
      - REJECT -> transitions course to REJECTED
      - REQUEST_REVISION -> transitions course to REVISION_REQUESTED
    """

    course = db.query(Course).filter(Course.id == id).first()

    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found."
        )

    if course.faculty_reviewer_id != user.id and user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You are not authorized to make a publication decision on this course."
        )

    if course.status not in [
        CourseLifecycleStatus.FACULTY_REVIEW,
        CourseLifecycleStatus.SUBMITTED
    ]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot submit faculty decision when course is in '{course.status}' state."
        )

    decision_clean = payload.decision.upper().strip()

    if decision_clean == "APPROVE":
        from app.models.ai_review import AIJobStatus

        latest_job = (
            db.query(AIReviewJob)
            .filter(AIReviewJob.course_id == course.id)
            .order_by(AIReviewJob.created_at.desc())
            .first()
        )

        if latest_job and latest_job.status in [
            AIJobStatus.QUEUED,
            AIJobStatus.PROCESSING,
            AIJobStatus.EXTRACTING,
            AIJobStatus.VERIFYING
        ]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot approve course while AI verification job is still in progress."
            )

        # Faculty approval is separate from publication.
        course.status = CourseLifecycleStatus.APPROVED

    elif decision_clean == "REJECT":
        course.status = CourseLifecycleStatus.REJECTED

    elif decision_clean == "REQUEST_REVISION":
        course.status = CourseLifecycleStatus.REVISION_REQUESTED

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid decision. Must be one of: 'APPROVE', 'REJECT', or 'REQUEST_REVISION'."
        )

    course.review_remarks = payload.remarks

    db.commit()
    db.refresh(course)

    return course


# ---------------- STUDENT FINAL PUBLICATION ----------------


@router.post("/{id}/publish", response_model=CourseResponse, tags=["Course Publication"])
def publish_approved_course(
    id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(require_role("student"))
):
    """
    Student publishes their course only after faculty approval.

    Lifecycle:
    APPROVED -> PUBLISHED

    Only the course owner can publish.
    """

    course = db.query(Course).filter(Course.id == id).first()

    if not course:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found."
        )

    if course.creator_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You do not own this course."
        )

    if course.status != CourseLifecycleStatus.APPROVED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Course must be approved by faculty before it can be published."
        )

    # Final publication happens only after explicit student action.
    course.status = CourseLifecycleStatus.PUBLISHED

    db.commit()
    db.refresh(course)

    return course
