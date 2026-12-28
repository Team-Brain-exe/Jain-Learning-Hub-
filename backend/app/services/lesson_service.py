from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.course import Course, Module, Lesson, CourseLifecycleStatus
from app.models.lesson_version import LessonVersion, VersionStatus
from app.models.upload_permission import UploadPermission, PermissionStatus


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def is_visible(lesson: Lesson, course: Course) -> bool:
    """Live version, or a pre-versioning lesson of a published course."""
    if lesson.versions:
        return any(v.is_live for v in lesson.versions)
    return course.status == CourseLifecycleStatus.PUBLISHED


def visible_lessons(db: Session, course_id: str) -> list:
    course = db.query(Course).filter(Course.id == course_id).first()
    lessons = db.query(Lesson).join(Module).filter(
        Module.course_id == course_id
    ).all()
    return [lesson for lesson in lessons if is_visible(lesson, course)]


def make_live(version: LessonVersion, publisher_id: str | None = None) -> None:
    """Publish an approved version and record the initiating publisher."""
    lesson = version.lesson

    for other in lesson.versions:
        other.is_live = False
        other.publish_at = None

    for field in ("title", "content", "duration_minutes", "media_asset_id"):
        setattr(lesson, field, getattr(version, field))

    version.is_live = True
    version.published_at = utcnow()

    if publisher_id is not None:
        version.published_by = publisher_id


def publish_due(db: Session) -> int:
    """Publish persisted scheduled versions whose time has come."""
    due = (
        db.query(LessonVersion)
        .filter(
            LessonVersion.publish_at <= utcnow(),
            LessonVersion.status == VersionStatus.APPROVED,
        )
        .order_by(LessonVersion.version_number)
        .all()
    )

    count = 0

    for version in due:
        if version.publish_at is None:
            continue

        course = version.lesson.module.course

        permission = db.query(UploadPermission).filter(
            UploadPermission.id == course.permission_id
        ).first()

        if permission and permission.status == PermissionStatus.APPROVED:
            # Preserve the creator ID recorded when the schedule was created.
            make_live(version, version.published_by)
            count += 1
        else:
            version.publish_at = None

    db.commit()
    return count
