"""Module and lesson authoring, per-lesson faculty review, versioning and publishing."""
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_serializer
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.auth_guards import CurrentUser, require_role, verify_approved_upload_permission
from app.models.course import Course, Module, Lesson, MediaAsset, UploadSessionStatus, CourseLifecycleStatus
from app.models.learning import LessonProgress
from app.models.lesson_version import LessonVersion, VersionStatus
from app.services.lesson_service import make_live, utcnow

router = APIRouter(prefix="/api", tags=["Modules & Lessons"])
creator = require_role("student")
faculty = require_role("faculty")


class ModuleIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    order_index: Optional[int] = Field(None, ge=0)


class ModulePatch(ModuleIn):
    title: Optional[str] = Field(None, min_length=1, max_length=255)


class LessonIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    content: Optional[str] = None
    duration_minutes: int = Field(10, ge=1)
    media_asset_id: Optional[str] = None
    order_index: Optional[int] = Field(None, ge=0)


class LessonPatch(LessonIn):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    duration_minutes: Optional[int] = Field(None, ge=1)


class ReviewIn(BaseModel):
    decision: Literal["approve", "reject", "request_changes"]
    feedback: Optional[str] = None


class PublishIn(BaseModel):
    publish_at: Optional[datetime] = None  # omit to publish now


class VersionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    lesson_id: str
    version_number: int
    title: str
    content: Optional[str]
    duration_minutes: int
    media_asset_id: Optional[str]
    status: VersionStatus
    feedback: Optional[str]
    is_live: bool
    publish_at: Optional[datetime]
    published_at: Optional[datetime]

    published_by: Optional[str]
    @field_serializer("publish_at", "published_at")
    def as_utc(self, value: Optional[datetime]):
        # Stored as naive UTC; without an offset browsers read it as local time.
        return value.replace(tzinfo=timezone.utc) if value else None


class PendingReviewOut(VersionOut):
    course_id: str
    course_title: str
    module_title: str


def owned_course(db: Session, course_id: str, user: CurrentUser, editing=True) -> Course:
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(404, "Course not found.")
    if course.creator_id != user.id:
        raise HTTPException(403, "You do not own this course.")
    verify_approved_upload_permission(db, user.id, course.permission_id)
    if editing and course.status in (CourseLifecycleStatus.AI_PROCESSING,
                                     CourseLifecycleStatus.FACULTY_REVIEW,
                                     CourseLifecycleStatus.APPROVED):
        raise HTTPException(409, "The whole course is under review or awaiting publication.")
    return course


def owned_module(db, module_id, user) -> Module:
    module = db.query(Module).filter(Module.id == module_id).first()
    if not module:
        raise HTTPException(404, "Module not found.")
    owned_course(db, module.course_id, user)
    return module


def owned_lesson(db, lesson_id, user, editing=True) -> Lesson:
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(404, "Lesson not found.")
    owned_course(db, lesson.module.course_id, user, editing)
    return lesson


def check_asset(db, asset_id, course: Course, user):
    if not asset_id:
        return
    asset = db.query(MediaAsset).filter(MediaAsset.id == asset_id).first()
    if not asset:
        raise HTTPException(404, "Media asset not found.")
    if (asset.uploader_id != user.id or asset.permission_id != course.permission_id
            or asset.course_id not in (None, course.id)):
        raise HTTPException(403, "This media asset cannot be used in this course.")
    if asset.upload_status != UploadSessionStatus.FINALIZED:
        raise HTTPException(400, "Media asset must be finalized first.")
    asset.course_id = course.id


def reorder(siblings, item, position):
    """Place item at position and renumber everything 0..n-1."""
    items = sorted((s for s in siblings if s is not item), key=lambda s: s.order_index)
    items.insert(len(items) if position is None else position, item)
    for index, each in enumerate(items):
        each.order_index = index


def module_out(m: Module):
    return {"id": m.id, "course_id": m.course_id, "title": m.title,
            "description": m.description, "order_index": m.order_index}


def has_live(lesson: Lesson) -> bool:
    if lesson.versions:
        return any(v.is_live for v in lesson.versions)
    return lesson.module.course.status == CourseLifecycleStatus.PUBLISHED


# ---------- modules ----------
@router.post("/courses/{course_id}/modules", status_code=201)
def create_module(course_id: str, body: ModuleIn, db: Session = Depends(get_db), user=Depends(creator)):
    course = owned_course(db, course_id, user)
    module = Module(title=body.title, description=body.description, order_index=0)
    course.modules.append(module)
    reorder(course.modules, module, body.order_index)
    db.commit()
    return module_out(module)


@router.patch("/modules/{module_id}")
def update_module(module_id: str, body: ModulePatch, db: Session = Depends(get_db), user=Depends(creator)):
    module = owned_module(db, module_id, user)
    if body.title is not None:
        module.title = body.title
    if "description" in body.model_fields_set:
        module.description = body.description
    if body.order_index is not None:
        reorder(module.course.modules, module, body.order_index)
    db.commit()
    return module_out(module)


def remove_lesson(db, lesson):
    if has_live(lesson):
        raise HTTPException(409, "Published lessons cannot be deleted.")
    db.query(LessonProgress).filter(LessonProgress.lesson_id == lesson.id).delete()
    db.delete(lesson)


@router.delete("/modules/{module_id}", status_code=204)
def delete_module(module_id: str, db: Session = Depends(get_db), user=Depends(creator)):
    module = owned_module(db, module_id, user)
    for lesson in list(module.lessons):
        remove_lesson(db, lesson)
    db.flush()
    db.expire(module, ["lessons"])
    db.delete(module)
    db.commit()


# ---------- lessons ----------
@router.post("/modules/{module_id}/lessons", status_code=201, response_model=VersionOut)
def create_lesson(module_id: str, body: LessonIn, db: Session = Depends(get_db), user=Depends(creator)):
    module = owned_module(db, module_id, user)
    check_asset(db, body.media_asset_id, module.course, user)
    # content stays off the Lesson row until a version is published
    lesson = Lesson(title=body.title, order_index=0)
    module.lessons.append(lesson)
    reorder(module.lessons, lesson, body.order_index)
    version = LessonVersion(lesson=lesson, version_number=1,
                            **body.model_dump(exclude={"order_index"}))
    db.add(version)
    db.commit()
    return version


@router.patch("/lessons/{lesson_id}", response_model=VersionOut)
def edit_lesson(lesson_id: str, body: LessonPatch, db: Session = Depends(get_db), user=Depends(creator)):
    """Drafts are saved in place; editing anything already submitted creates a new version."""
    lesson = owned_lesson(db, lesson_id, user)
    course = lesson.module.course
    if not lesson.versions:  # pre-versioning lesson: snapshot it before the first edit
        published = course.status == CourseLifecycleStatus.PUBLISHED
        db.add(LessonVersion(
            lesson=lesson, version_number=1, title=lesson.title, content=lesson.content,
            duration_minutes=lesson.duration_minutes, media_asset_id=lesson.media_asset_id,
            status=VersionStatus.APPROVED if published else VersionStatus.DRAFT,
            is_live=published))
        db.flush()
    version = lesson.versions[-1]
    if version.status == VersionStatus.IN_REVIEW:
        raise HTTPException(409, "This version is under review.")
    changes = body.model_dump(exclude_unset=True, exclude={"order_index"})
    if any(changes.get(k, "") is None for k in ("title", "duration_minutes")):
        raise HTTPException(422, "title and duration_minutes cannot be null.")
    check_asset(db, changes.get("media_asset_id"), course, user)
    if changes and version.status != VersionStatus.DRAFT:
        version = LessonVersion(
            lesson=lesson, version_number=version.version_number + 1, title=version.title,
            content=version.content, duration_minutes=version.duration_minutes,
            media_asset_id=version.media_asset_id, status=VersionStatus.DRAFT)
        db.add(version)
    for key, value in changes.items():
        setattr(version, key, value)
    if body.order_index is not None:
        reorder(lesson.module.lessons, lesson, body.order_index)
    db.commit()
    return version


@router.delete("/lessons/{lesson_id}", status_code=204)
def delete_lesson(lesson_id: str, db: Session = Depends(get_db), user=Depends(creator)):
    remove_lesson(db, owned_lesson(db, lesson_id, user))
    db.commit()


@router.get("/lessons/{lesson_id}/versions", response_model=list[VersionOut])
def version_history(lesson_id: str, db: Session = Depends(get_db), user=Depends(creator)):
    return owned_lesson(db, lesson_id, user, editing=False).versions


@router.post("/lessons/{lesson_id}/submit", response_model=VersionOut)
def submit_lesson(lesson_id: str, db: Session = Depends(get_db), user=Depends(creator)):
    lesson = owned_lesson(db, lesson_id, user)
    version = lesson.versions[-1] if lesson.versions else None
    if not version or version.status != VersionStatus.DRAFT:
        raise HTTPException(409, "There is no draft to submit.")
    if not (version.content or version.media_asset_id):
        raise HTTPException(400, "Add content or media before submitting.")
    version.status = VersionStatus.IN_REVIEW
    version.submitted_at = utcnow()
    db.commit()
    return version


# ---------- faculty review ----------
@router.get("/lesson-reviews/pending", response_model=list[PendingReviewOut])
def pending_reviews(db: Session = Depends(get_db), user=Depends(faculty)):
    versions = (db.query(LessonVersion).join(Lesson).join(Module).join(Course)
                .filter(Course.faculty_reviewer_id == user.id,
                        LessonVersion.status == VersionStatus.IN_REVIEW)
                .order_by(LessonVersion.submitted_at).all())
    return [PendingReviewOut(
        **VersionOut.model_validate(v).model_dump(),
        course_id=v.lesson.module.course_id,
        course_title=v.lesson.module.course.title,
        module_title=v.lesson.module.title,
    ) for v in versions]


@router.post("/lesson-versions/{version_id}/review", response_model=VersionOut)
def review_version(version_id: str, body: ReviewIn, db: Session = Depends(get_db), user=Depends(faculty)):
    version = db.query(LessonVersion).filter(LessonVersion.id == version_id).first()
    if not version:
        raise HTTPException(404, "Lesson version not found.")
    if version.lesson.module.course.faculty_reviewer_id != user.id:
        raise HTTPException(403, "You are not the assigned reviewer.")
    if version.status != VersionStatus.IN_REVIEW:
        raise HTTPException(409, "This version is not awaiting review.")
    if body.decision != "approve" and not (body.feedback or "").strip():
        raise HTTPException(400, "Feedback is required.")
    version.status = {"approve": VersionStatus.APPROVED, "reject": VersionStatus.REJECTED,
                      "request_changes": VersionStatus.CHANGES_REQUESTED}[body.decision]
    version.feedback, version.reviewer_id, version.reviewed_at = body.feedback, user.id, utcnow()
    db.commit()
    return version


# ---------- publishing ----------
@router.post("/lesson-versions/{version_id}/publish", response_model=VersionOut)
def publish_version(version_id: str, body: PublishIn = PublishIn(),
                    db: Session = Depends(get_db), user=Depends(creator)):
    version = db.query(LessonVersion).filter(LessonVersion.id == version_id).first()
    if not version:
        raise HTTPException(404, "Lesson version not found.")
    owned_lesson(db, version.lesson_id, user, editing=False)
    if version.status != VersionStatus.APPROVED:
        raise HTTPException(400, "Only approved versions can be published.")
    if any(v.is_live and v.version_number >= version.version_number for v in version.lesson.versions):
        raise HTTPException(409, "This or a newer version is already published.")
    if body.publish_at is None:
        make_live(version, user.id)
    else:
        if body.publish_at.tzinfo is None:
            raise HTTPException(422, "publish_at needs a timezone, e.g. +05:30.")
        when = body.publish_at.astimezone(timezone.utc).replace(tzinfo=None)
        if when <= utcnow():
            raise HTTPException(422, "publish_at must be in the future.")
        for other in version.lesson.versions:
            other.publish_at = None
        version.publish_at = when
        version.published_by = user.id
    db.commit()
    return version


@router.delete("/lesson-versions/{version_id}/schedule", response_model=VersionOut)
def cancel_schedule(version_id: str, db: Session = Depends(get_db), user=Depends(creator)):
    version = db.query(LessonVersion).filter(LessonVersion.id == version_id).first()
    if not version:
        raise HTTPException(404, "Lesson version not found.")
    owned_lesson(db, version.lesson_id, user, editing=False)

    if version.publish_at is None:
        raise HTTPException(409, "This lesson version has no scheduled publication.")

    version.publish_at = None
    version.published_by = None
    db.commit()
    return version
