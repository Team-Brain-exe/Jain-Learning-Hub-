import pytest
from app.models.upload_permission import VerifiedFaculty, UploadPermission, PermissionStatus
from app.models.course import CourseLifecycleStatus


@pytest.fixture(autouse=True)
def seed_final_persistence_data(db_session, tmp_path, monkeypatch):
    monkeypatch.setenv("STORAGE_LOCAL_DIR", str(tmp_path / "storage_objects"))
    monkeypatch.setenv("STORAGE_SIGNING_SECRET", "test-storage-signing-secret-32-chars")

    if not db_session.query(VerifiedFaculty).filter_by(id="fac_reviewer").first():
        f1 = VerifiedFaculty(
            id="fac_reviewer",
            name="Test fac_reviewer",
            email="sharma@jain.ac.in",
            department="CSE",
            is_active=True,
        )
        db_session.add(f1)

    perm = UploadPermission(
        id="perm_fp_01",
        student_id="student_creator",
        faculty_id="fac_reviewer",
        title="Full Persistence Course",
        content_type="academic",
        format="video",
        consent_declared=True,
        status=PermissionStatus.APPROVED,
    )
    db_session.add(perm)
    db_session.commit()


def test_quiz_persistence_crud_and_ownership(client, auth_headers):
    c_res = client.post(
        "/api/courses",
        json={
            "permission_id": "perm_fp_01",
            "title": "Quiz Persistence Course",
            "category": "academic",
            "level": "beginner",
            "modules": [{"title": "Mod 1", "lessons": [{"title": "Les 1", "duration_minutes": 10}]}],
        },
        headers=auth_headers["student_creator"],
    )
    assert c_res.status_code == 201
    c_id = c_res.json()["id"]

    quiz_payload = {
        "title": "Module 1 Assessment",
        "passing_score_percentage": 80.0,
        "questions": [
            {
                "question_text": "What is 2 + 2?",
                "options": ["3", "4", "5"],
                "correct_option_index": 1,
                "order_index": 1,
            }
        ],
    }

    # Non-owner blocked -> 403
    bad_put = client.put(f"/api/courses/{c_id}/quiz", json=quiz_payload, headers=auth_headers["student_other"])
    assert bad_put.status_code == 403

    # Creator creates quiz via PUT -> 200
    put_res = client.put(f"/api/courses/{c_id}/quiz", json=quiz_payload, headers=auth_headers["student_creator"])
    assert put_res.status_code == 200
    assert put_res.json()["title"] == "Module 1 Assessment"
    assert put_res.json()["questions"][0]["correct_option_index"] == 1

    # Creator can fetch draft course quiz -> 200
    get_res = client.get(f"/api/courses/{c_id}/quiz", headers=auth_headers["student_creator"])
    assert get_res.status_code == 200
    assert len(get_res.json()["questions"]) == 1

    # Creator updates quiz via POST -> 201
    updated_payload = {
        "title": "Updated Assessment",
        "passing_score_percentage": 75.0,
        "questions": [
            {
                "question_text": "Updated question?",
                "options": ["Yes", "No"],
                "correct_option_index": 0,
                "order_index": 1,
            },
            {
                "question_text": "Second question?",
                "options": ["A", "B"],
                "correct_option_index": 1,
                "order_index": 2,
            },
        ],
    }
    post_res = client.post(f"/api/courses/{c_id}/quiz", json=updated_payload, headers=auth_headers["student_creator"])
    assert post_res.status_code == 201
    assert post_res.json()["title"] == "Updated Assessment"
    assert len(post_res.json()["questions"]) == 2

    # Delete quiz -> 200, then GET -> 404
    del_res = client.delete(f"/api/courses/{c_id}/quiz", headers=auth_headers["student_creator"])
    assert del_res.status_code == 200
    after_del = client.get(f"/api/courses/{c_id}/quiz", headers=auth_headers["student_creator"])
    assert after_del.status_code == 404


def test_my_courses_revision_resubmission_and_certificates(client, auth_headers):
    # 1. Upload and finalize a video asset
    up_init = client.post(
        "/api/uploads/request",
        json={
            "permission_id": "perm_fp_01",
            "file_name": "revised_lecture.mp4",
            "file_type": "video",
            "mime_type": "video/mp4",
            "file_size_bytes": 18,
        },
        headers=auth_headers["student_creator"],
    ).json()
    assert client.put(up_init["upload_url"], content=b"revised-mp4-stream").status_code == 200
    assert (
        client.post(
            "/api/uploads/finalize",
            json={"permission_id": "perm_fp_01", "asset_id": up_init["asset_id"]},
            headers=auth_headers["student_creator"],
        ).status_code
        == 200
    )

    # 2. Create draft course & quiz
    c_res = client.post(
        "/api/courses",
        json={
            "permission_id": "perm_fp_01",
            "title": "Revision Flow Course",
            "description": "Initial description",
            "category": "academic",
            "level": "beginner",
            "modules": [{"title": "Old Mod", "lessons": [{"title": "Old Lesson", "duration_minutes": 10}]}],
        },
        headers=auth_headers["student_creator"],
    )
    assert c_res.status_code == 201
    c_id = c_res.json()["id"]

    client.put(
        f"/api/courses/{c_id}/quiz",
        json={
            "title": "Final Quiz",
            "passing_score_percentage": 70.0,
            "questions": [
                {"question_text": "Pass?", "options": ["Yes", "No"], "correct_option_index": 0}
            ],
        },
        headers=auth_headers["student_creator"],
    )

    # GET /api/courses/me includes draft
    me_res = client.get("/api/courses/me", headers=auth_headers["student_creator"])
    assert me_res.status_code == 200
    assert any(c["id"] == c_id and c["status"] == "DRAFT" for c in me_res.json())

    # 3. Submit -> Faculty requests revision with feedback
    assert client.post(f"/api/courses/{c_id}/submit", headers=auth_headers["student_creator"]).status_code == 200
    rev_dec = client.post(
        f"/api/courses/faculty/reviews/{c_id}/decision",
        json={"decision": "REQUEST_REVISION", "remarks": "Attach revised video and expand lesson."},
        headers=auth_headers["fac_reviewer"],
    )
    assert rev_dec.status_code == 200
    assert rev_dec.json()["status"] == "REVISION_REQUESTED"
    assert rev_dec.json()["review_remarks"] == "Attach revised video and expand lesson."

    # 4. Student revises modules, lessons, content, and attaches finalized video
    patch_res = client.patch(
        f"/api/courses/{c_id}",
        json={
            "title": "Revision Flow Course v2",
            "modules": [
                {
                    "title": "Revised Module",
                    "lessons": [
                        {
                            "title": "Revised Lesson with Video",
                            "content": "Expanded explanation",
                            "duration_minutes": 25,
                            "media_asset_id": up_init["asset_id"],
                        }
                    ],
                }
            ],
        },
        headers=auth_headers["student_creator"],
    )
    assert patch_res.status_code == 200
    patched = patch_res.json()
    assert patched["title"] == "Revision Flow Course v2"
    assert patched["modules"][0]["lessons"][0]["media_asset_id"] == up_init["asset_id"]
    assert patched["review_remarks"] == "Attach revised video and expand lesson."
    revised_lesson_id = patched["modules"][0]["lessons"][0]["id"]

        # 5. Student resubmits -> Faculty approves
    resub = client.post(
        f"/api/courses/{c_id}/resubmit",
        headers=auth_headers["student_creator"]
    )
    assert resub.status_code == 200
    assert resub.json()["status"] == "FACULTY_REVIEW"

    app_dec = client.post(
        f"/api/courses/faculty/reviews/{c_id}/decision",
        json={"decision": "APPROVE", "remarks": "Approved after revision."},
        headers=auth_headers["fac_reviewer"],
    )
    assert app_dec.status_code == 200
    assert app_dec.json()["status"] == "APPROVED"

    # Student explicitly publishes the approved course
    publish_res = client.post(
        f"/api/courses/{c_id}/publish",
        headers=auth_headers["student_creator"],
    )
    assert publish_res.status_code == 200, publish_res.text
    assert publish_res.json()["status"] == "PUBLISHED"

    # 6. Learner enrolls, completes revised lesson, passes quiz -> Completion + Peer Educator certs
    assert client.post(f"/api/courses/{c_id}/enroll", headers=auth_headers["learner_101"]).status_code == 201
    assert (
        client.post(
            f"/api/lessons/{revised_lesson_id}/progress",
            json={"is_completed": True},
            headers=auth_headers["learner_101"],
        ).status_code
        == 200
    )
    quiz_detail = client.get(f"/api/courses/{c_id}/quiz", headers=auth_headers["learner_101"]).json()
    q_id = quiz_detail["questions"][0]["id"]
    attempt = client.post(
        f"/api/quizzes/{quiz_detail['id']}/attempts",
        json={"answers": [{"question_id": q_id, "selected_option_index": 0}]},
        headers=auth_headers["learner_101"],
    )
    assert attempt.status_code == 200
    assert attempt.json()["passed"] is True

    elig_learner = client.get(
        f"/api/courses/{c_id}/certificate-eligibility", headers=auth_headers["learner_101"]
    ).json()
    assert elig_learner["is_eligible_for_completion_cert"] is True

    elig_creator = client.get(
        f"/api/courses/{c_id}/certificate-eligibility", headers=auth_headers["student_creator"]
    ).json()
    assert elig_creator["is_eligible_for_peer_educator_cert"] is True

    comp_cert = client.post(
        "/api/admin/certificates/issue",
        json={"recipient_id": "learner_101", "course_id": c_id, "certificate_type": "COURSE_COMPLETION"},
        headers=auth_headers["admin_user"],
    )
    assert comp_cert.status_code == 201
    peer_cert = client.post(
        "/api/admin/certificates/issue",
        json={"recipient_id": "student_creator", "course_id": c_id, "certificate_type": "PEER_EDUCATOR"},
        headers=auth_headers["admin_user"],
    )
    assert peer_cert.status_code == 201
