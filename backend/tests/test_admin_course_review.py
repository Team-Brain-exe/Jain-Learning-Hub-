import uuid

import pytest

from app.models.course import Course, CourseLifecycleStatus
from app.models.upload_permission import UploadPermission, PermissionStatus
from app.services.notification_service import EmailNotificationService


def make_course(db_session, status=CourseLifecycleStatus.SUBMITTED, creator_id="student_101"):
    permission_id = str(uuid.uuid4())
    course_id = str(uuid.uuid4())

    permission = UploadPermission(
        id=permission_id,
        student_id=creator_id,
        faculty_id="fac_1",
        title="Admin review test",
        content_type="academic",
        format="video",
        description="Test permission",
        consent_declared=True,
        status=PermissionStatus.APPROVED,
    )
    course = Course(
        id=course_id,
        creator_id=creator_id,
        permission_id=permission_id,
        title="Admin Review Test Course",
        slug=f"admin-review-{uuid.uuid4().hex[:10]}",
        category="academic",
        level="beginner",
        status=status,
        review_remarks="Please review this course.",
    )

    db_session.add(permission)
    db_session.add(course)
    db_session.flush()
    return course


def test_admin_review_queue_returns_expected_fields_and_filters(client, db_session, auth_headers):
    submitted = make_course(db_session)
    make_course(db_session, status=CourseLifecycleStatus.AI_PROCESSING)
    make_course(db_session, status=CourseLifecycleStatus.DRAFT)

    response = client.get(
        "/api/courses/admin/review-queue",
        headers=auth_headers["admin_user"],
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data) == 2

    item = next(row for row in data if row["id"] == submitted.id)
    assert item["title"] == submitted.title
    assert item["slug"] == submitted.slug
    assert item["status"] == "SUBMITTED"
    assert item["creator_id"] == "student_101"
    assert item["creator_email"] == "student101@example.com"
    assert item["review_remarks"] == "Please review this course."
    assert "created_at" in item
    assert "updated_at" in item
    assert "faculty_reviewer_id" in item

    filtered = client.get(
        "/api/courses/admin/review-queue?status=AI_PROCESSING",
        headers=auth_headers["admin_user"],
    )
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1
    assert filtered.json()[0]["status"] == "AI_PROCESSING"

    invalid_filter = client.get(
        "/api/courses/admin/review-queue?status=PUBLISHED",
        headers=auth_headers["admin_user"],
    )
    assert invalid_filter.status_code == 422


def test_admin_review_queue_requires_admin(client, auth_headers):
    no_auth = client.get("/api/courses/admin/review-queue")
    assert no_auth.status_code == 401

    student = client.get(
        "/api/courses/admin/review-queue",
        headers=auth_headers["student_101"],
    )
    assert student.status_code == 403


def test_admin_can_assign_reassign_and_repeat_without_duplicate_notification(
    client, db_session, auth_headers, monkeypatch
):
    course = make_course(db_session, status=CourseLifecycleStatus.FACULTY_REVIEW)
    notifications = []

    def fake_notification(**kwargs):
        notifications.append(kwargs)
        return {"status": "SENT"}

    monkeypatch.setattr(
        EmailNotificationService,
        "send_faculty_course_review_notification",
        staticmethod(fake_notification),
    )

    first = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["admin_user"],
    )
    assert first.status_code == 200
    assert first.json()["reviewer_id"] == "fac_1"
    assert first.json()["changed"] is True
    assert first.json()["status"] == "FACULTY_REVIEW"
    assert len(notifications) == 1

    repeated = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["admin_user"],
    )
    assert repeated.status_code == 200
    assert repeated.json()["changed"] is False
    assert len(notifications) == 1

    reassigned = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_2"},
        headers=auth_headers["admin_user"],
    )
    assert reassigned.status_code == 200
    assert reassigned.json()["reviewer_id"] == "fac_2"
    assert reassigned.json()["changed"] is True
    assert len(notifications) == 2

    db_session.refresh(course)
    assert course.faculty_reviewer_id == "fac_2"
    assert course.status == CourseLifecycleStatus.FACULTY_REVIEW


def test_assignment_validates_course_reviewer_and_creator(client, db_session, auth_headers):
    course = make_course(db_session)

    missing = client.patch(
        "/api/courses/admin/missing-course-id/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["admin_user"],
    )
    assert missing.status_code == 404

    invalid_reviewer = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_reviewer"},
        headers=auth_headers["admin_user"],
    )
    assert invalid_reviewer.status_code == 400

    self_review = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "student_101"},
        headers=auth_headers["admin_user"],
    )
    assert self_review.status_code == 400

    blank_reviewer = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "   "},
        headers=auth_headers["admin_user"],
    )
    assert blank_reviewer.status_code == 422


def test_assignment_rejects_non_admin_and_disallowed_lifecycle_states(
    client, db_session, auth_headers
):
    course = make_course(db_session, status=CourseLifecycleStatus.PUBLISHED)

    non_admin = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["student_101"],
    )
    assert non_admin.status_code == 403

    unauthenticated = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
    )
    assert unauthenticated.status_code == 401

    rejected = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["admin_user"],
    )
    assert rejected.status_code == 409

    db_session.refresh(course)
    assert course.status == CourseLifecycleStatus.PUBLISHED
    assert course.faculty_reviewer_id is None

from app.models.user import User
from app.models.upload_permission import VerifiedFaculty


def test_assignment_rejects_inactive_or_mismatched_verified_faculty(
    client, db_session, auth_headers
):
    course = make_course(db_session)

    # Inactive directory entry must not qualify.
    verified = db_session.query(VerifiedFaculty).filter_by(id="fac_1").first()
    verified.is_active = False
    db_session.flush()

    inactive_directory = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["admin_user"],
    )
    assert inactive_directory.status_code == 400

    # Restore active status, but make the directory email mismatch the account.
    verified.is_active = True
    verified.email = "different@jain.ac.in"
    db_session.flush()

    mismatched_directory = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["admin_user"],
    )
    assert mismatched_directory.status_code == 400

    # An inactive faculty account must also be rejected.
    verified.email = "rao@jain.ac.in"
    faculty_user = db_session.query(User).filter_by(id="fac_1").first()
    faculty_user.is_active = False
    db_session.flush()

    inactive_account = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["admin_user"],
    )
    assert inactive_account.status_code == 400


def test_assignment_before_faculty_review_does_not_send_notification(
    client, db_session, auth_headers, monkeypatch
):
    course = make_course(db_session, status=CourseLifecycleStatus.SUBMITTED)
    notifications = []

    def fake_notification(**kwargs):
        notifications.append(kwargs)
        return {"status": "SENT"}

    monkeypatch.setattr(
        EmailNotificationService,
        "send_faculty_course_review_notification",
        staticmethod(fake_notification),
    )

    response = client.patch(
        f"/api/courses/admin/{course.id}/reviewer",
        json={"reviewer_id": "fac_1"},
        headers=auth_headers["admin_user"],
    )

    assert response.status_code == 200
    assert response.json()["changed"] is True
    assert response.json()["status"] == "SUBMITTED"
    assert notifications == []

    db_session.refresh(course)
    assert course.faculty_reviewer_id == "fac_1"
    assert course.status == CourseLifecycleStatus.SUBMITTED
