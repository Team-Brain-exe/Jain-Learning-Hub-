
import pytest

from app.models.upload_permission import (
    VerifiedFaculty,
    UploadPermission,
    PermissionStatus,
)


@pytest.fixture(autouse=True)
def seed_test_submission_data(db_session):
    # Verified faculty
    f1 = VerifiedFaculty(
        id="fac_reviewer",
        name="Prof. Sharma",
        email="sharma@jain.ac.in",
        department="AI",
        is_active=True,
    )
    f2 = VerifiedFaculty(
        id="fac_unassigned",
        name="Dr. Unassigned",
        email="unassigned@jain.ac.in",
        department="ECE",
        is_active=True,
    )
    db_session.add_all([f1, f2])

    # Approved upload permission
    perm = UploadPermission(
        id="perm_course_sub",
        student_id="student_creator",
        faculty_id="fac_reviewer",
        title="Deep Learning with PyTorch",
        content_type="academic",
        format="video",
        consent_declared=True,
        status=PermissionStatus.APPROVED,
    )
    db_session.add(perm)
    db_session.commit()


def test_course_submission_triggers_ai_job_and_state_transition(
    client, auth_headers, monkeypatch
):
    # Capture faculty email notifications without sending real emails.
    notifications = []

    def fake_send_notification(**kwargs):
        notifications.append(kwargs)
        return {"status": "SENT"}

    monkeypatch.setattr(
        "app.routers.courses.EmailNotificationService.send_faculty_course_review_notification",
        staticmethod(fake_send_notification),
    )

    # 1. Create course draft
    course_payload = {
        "permission_id": "perm_course_sub",
        "title": "Deep Learning with PyTorch",
        "category": "academic",
        "level": "intermediate",
        "modules": [
            {
                "title": "Tensors & Autograd",
                "lessons": [
                    {
                        "title": "Tensor Math",
                        "duration_minutes": 20,
                    }
                ],
            }
        ],
    }

    c_res = client.post(
        "/api/courses",
        json=course_payload,
        headers=auth_headers["student_creator"],
    )

    assert c_res.status_code == 201
    c_id = c_res.json()["id"]
    assert c_res.json()["status"] == "DRAFT"

    # 2. Non-owner cannot submit course
    unauth_sub = client.post(
        f"/api/courses/{c_id}/submit",
        headers=auth_headers["student_other"],
    )
    assert unauth_sub.status_code == 403

    # Unauthorized submission must not trigger an email.
    assert len(notifications) == 0

    # 3. Creator submits course
    sub_res = client.post(
        f"/api/courses/{c_id}/submit",
        headers=auth_headers["student_creator"],
    )

    assert sub_res.status_code == 200
    sub_data = sub_res.json()

    assert sub_data["course_id"] == c_id
    assert sub_data["status"] == "FACULTY_REVIEW"
    assert sub_data["ai_job_id"] is not None

    # 4. Verify faculty notification was sent after AI review.
    assert len(notifications) == 1
    assert notifications[0]["faculty_email"] == "sharma@jain.ac.in"
    assert notifications[0]["faculty_name"] == "Test fac_reviewer"
    assert notifications[0]["course_id"] == c_id
    assert (
        notifications[0]["course_title"]
        == "Deep Learning with PyTorch"
    )
    assert (
        "Email notification sent successfully"
        in sub_data["message"]
    )


def test_faculty_review_listing_and_inspection(client, auth_headers):
    # 1. Create and submit course
    course_payload = {
        "permission_id": "perm_course_sub",
        "title": "Computer Vision Principles",
        "category": "academic",
        "level": "advanced",
    }

    c_id = client.post(
        "/api/courses",
        json=course_payload,
        headers=auth_headers["student_creator"],
    ).json()["id"]

    submit_res = client.post(
        f"/api/courses/{c_id}/submit",
        headers=auth_headers["student_creator"],
    )
    assert submit_res.status_code == 200

    # 2. Assigned faculty lists pending reviews
    fac_reviews = client.get(
        "/api/courses/faculty/reviews",
        headers=auth_headers["fac_reviewer"],
    )

    assert fac_reviews.status_code == 200
    assert any(c["id"] == c_id for c in fac_reviews.json())

    # 3. Unassigned faculty cannot view course details
    unassigned_view = client.get(
        f"/api/courses/faculty/reviews/{c_id}",
        headers=auth_headers["fac_unassigned"],
    )
    assert unassigned_view.status_code == 403

    # 4. Assigned faculty views detailed review and AI findings
    fac_detail = client.get(
        f"/api/courses/faculty/reviews/{c_id}",
        headers=auth_headers["fac_reviewer"],
    )

    assert fac_detail.status_code == 200
    detail_data = fac_detail.json()
    assert detail_data["course_id"] == c_id
    assert detail_data["latest_ai_job"] is not None
    assert detail_data["latest_ai_job"]["status"] == "COMPLETED"
    assert len(detail_data["latest_ai_job"]["findings"]) > 0


def test_faculty_decision_publication_workflow(client, auth_headers):
    # 1. Student creates a course draft
    course_payload = {
        "permission_id": "perm_course_sub",
        "title": "Natural Language Processing",
        "category": "academic",
        "level": "intermediate",
    }

    create_res = client.post(
        "/api/courses",
        json=course_payload,
        headers=auth_headers["student_creator"],
    )

    assert create_res.status_code == 201
    c_id = create_res.json()["id"]

    # 2. Student submits the course for faculty review
    submit_res = client.post(
        f"/api/courses/{c_id}/submit",
        headers=auth_headers["student_creator"],
    )

    assert submit_res.status_code == 200
    assert submit_res.json()["status"] == "FACULTY_REVIEW"

    # 3. Course must not appear in public catalog before approval
    catalog_before = client.get("/api/courses").json()
    assert all(c["id"] != c_id for c in catalog_before)

    # 4. Assigned faculty approves the course
    dec_res = client.post(
        f"/api/courses/faculty/reviews/{c_id}/decision",
        json={
            "decision": "APPROVE",
            "remarks": "Excellent academic rigor and presentation.",
        },
        headers=auth_headers["fac_reviewer"],
    )

    assert dec_res.status_code == 200
    assert dec_res.json()["status"] == "APPROVED"

    # 5. Faculty approval alone must NOT publish the course
    catalog_after_approval = client.get("/api/courses").json()
    assert all(c["id"] != c_id for c in catalog_after_approval)

    # 6. Student explicitly publishes the faculty-approved course
    publish_res = client.post(
        f"/api/courses/{c_id}/publish",
        headers=auth_headers["student_creator"],
    )

    assert publish_res.status_code == 200, publish_res.text
    assert publish_res.json()["status"] == "PUBLISHED"

    # 7. Course becomes visible in the public catalog only after publishing
    catalog_after_publish = client.get("/api/courses").json()
    assert any(c["id"] == c_id for c in catalog_after_publish)


def test_faculty_request_revision_workflow(client, auth_headers):
    # 1. Create and submit course
    course_payload = {
        "permission_id": "perm_course_sub",
        "title": "Quantum Computing 101",
        "category": "academic",
        "level": "beginner",
    }

    c_id = client.post(
        "/api/courses",
        json=course_payload,
        headers=auth_headers["student_creator"],
    ).json()["id"]

    submit_res = client.post(
        f"/api/courses/{c_id}/submit",
        headers=auth_headers["student_creator"],
    )
    assert submit_res.status_code == 200

    # 2. Faculty requests revision with remarks
    rev_res = client.post(
        f"/api/courses/faculty/reviews/{c_id}/decision",
        json={
            "decision": "REQUEST_REVISION",
            "remarks": "Please fix slide 4 qubit definition.",
        },
        headers=auth_headers["fac_reviewer"],
    )

    assert rev_res.status_code == 200
    assert rev_res.json()["status"] == "REVISION_REQUESTED"

    # 3. Course remains hidden from public catalog
    catalog = client.get("/api/courses").json()
    assert all(c["id"] != c_id for c in catalog)

    # 4. Creator can update the course after revision request
    patch_res = client.patch(
        f"/api/courses/{c_id}",
        json={
            "description": "Updated with corrected qubit diagrams",
        },
        headers=auth_headers["student_creator"],
    )

    assert patch_res.status_code == 200
    assert patch_res.json()["description"] == (
        "Updated with corrected qubit diagrams"
    )
