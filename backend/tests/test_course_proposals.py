def create_proposal(client, headers):
    response = client.post(
        "/api/course-proposals",
        json={
            "title": "Machine Learning Proposal",
            "description": "A beginner machine learning course.",
            "subject": "Artificial Intelligence",
            "objectives": "Understand machine learning fundamentals.",
            "planned_content": "Python, regression and classification.",
            "content_format": "text",
            "faculty_id": "fac_1",
        },
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()

def prepare_permission_link_case(
    client,
    db_session,
    headers,
    *,
    permission_student_id="student_101",
    permission_faculty_id="fac_1",
    consent_declared=True,
    permission_status=None,
    proposal_status="APPROVED",
):
    from datetime import datetime, timezone

    from app.models.course_proposal import CourseProposal
    from app.models.upload_permission import UploadPermission, PermissionStatus

    proposal = create_proposal(client, headers)

    proposal_record = db_session.query(CourseProposal).filter(
        CourseProposal.id == proposal["id"]
    ).first()
    proposal_record.status = proposal_status

    permission = UploadPermission(
        student_id=permission_student_id,
        faculty_id=permission_faculty_id,
        title="Machine Learning Course",
        content_type="academic",
        format="pdf",
        description="Approved course content permission",
        consent_declared=consent_declared,
        consent_declared_at=(
            datetime.now(timezone.utc) if consent_declared else None
        ),
        status=permission_status or PermissionStatus.APPROVED,
    )

    db_session.add(permission)
    db_session.commit()

    return proposal["id"], permission.id


def test_student_can_link_approved_permission_to_approved_proposal(
    client, auth_headers, db_session
):
    headers = auth_headers["student_101"]
    proposal_id, permission_id = prepare_permission_link_case(
        client, db_session, headers
    )

    response = client.post(
        f"/api/course-proposals/{proposal_id}/link-permission",
        json={"permission_id": permission_id},
        headers=headers,
    )

    assert response.status_code == 200, response.text
    assert response.json()["linked_permission_id"] == permission_id


def test_cannot_link_permission_before_proposal_approval(
    client, auth_headers, db_session
):
    proposal_id, permission_id = prepare_permission_link_case(
        client,
        db_session,
        auth_headers["student_101"],
        proposal_status="PENDING",
    )

    response = client.post(
        f"/api/course-proposals/{proposal_id}/link-permission",
        json={"permission_id": permission_id},
        headers=auth_headers["student_101"],
    )

    assert response.status_code == 409


def test_cannot_link_another_students_permission(
    client, auth_headers, db_session
):
    proposal_id, permission_id = prepare_permission_link_case(
        client,
        db_session,
        auth_headers["student_101"],
        permission_student_id="student_abc",
    )

    response = client.post(
        f"/api/course-proposals/{proposal_id}/link-permission",
        json={"permission_id": permission_id},
        headers=auth_headers["student_101"],
    )

    assert response.status_code == 403


def test_cannot_link_permission_without_declared_consent(
    client, auth_headers, db_session
):
    proposal_id, permission_id = prepare_permission_link_case(
        client,
        db_session,
        auth_headers["student_101"],
        consent_declared=False,
    )

    response = client.post(
        f"/api/course-proposals/{proposal_id}/link-permission",
        json={"permission_id": permission_id},
        headers=auth_headers["student_101"],
    )

    assert response.status_code == 409


def test_cannot_link_permission_assigned_to_different_faculty(
    client, auth_headers, db_session
):
    proposal_id, permission_id = prepare_permission_link_case(
        client,
        db_session,
        auth_headers["student_101"],
        permission_faculty_id="fac_2",
    )

    response = client.post(
        f"/api/course-proposals/{proposal_id}/link-permission",
        json={"permission_id": permission_id},
        headers=auth_headers["student_101"],
    )

    assert response.status_code == 409


def test_another_student_cannot_link_permission_to_proposal(
    client, auth_headers, db_session
):
    proposal_id, permission_id = prepare_permission_link_case(
        client,
        db_session,
        auth_headers["student_101"],
    )

    response = client.post(
        f"/api/course-proposals/{proposal_id}/link-permission",
        json={"permission_id": permission_id},
        headers=auth_headers["student_abc"],
    )

    assert response.status_code == 403
from io import BytesIO
import zipfile
from unittest.mock import patch

import pytest

from app.services.notification_service import EmailNotificationService


def _make_minimal_ooxml_bytes(inner_path: str) -> bytes:
    buf = BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("[Content_Types].xml", "<Types></Types>")
        zf.writestr(inner_path, "<xml>Proposal</xml>")
    return buf.getvalue()


@pytest.fixture(autouse=True)
def isolate_storage_for_proposals(tmp_path, monkeypatch):
    monkeypatch.setenv("STORAGE_LOCAL_DIR", str(tmp_path / "storage_objects"))
    monkeypatch.setenv("STORAGE_SIGNING_SECRET", "test-storage-signing-secret-32-chars")


def test_proposal_draft_document_upload_and_validation(client, auth_headers):
    # 1. Student creates proposal draft -> DRAFT
    res = client.post(
        "/api/course-proposals",
        json={
            "title": "Applied Machine Learning",
            "description": "Hands-on introduction to supervised and unsupervised learning.",
            "subject": "Artificial Intelligence",
            "objectives": "Build, evaluate, and deploy ML models.",
            "planned_content": "Week 1: Regression, Week 2: Trees, Week 3: Neural Nets",
            "content_format": "video",
        },
        headers=auth_headers["student_101"],
    )
    assert res.status_code == 201
    prop = res.json()
    assert prop["status"] == "DRAFT"
    assert prop["content_format"] == "video"
    assert prop["current_version"] == 1
    assert len(prop["versions"]) == 1
    p_id = prop["id"]

    # No-op PATCH does not increment version
    noop = client.patch(f"/api/course-proposals/{p_id}", json={}, headers=auth_headers["student_101"])
    assert noop.status_code == 200
    assert noop.json()["current_version"] == 1

    # Self-review assignment via PATCH blocked (400)
    self_patch = client.patch(
        f"/api/course-proposals/{p_id}",
        json={"faculty_id": "student_101"},
        headers=auth_headers["student_101"],
    )
    assert self_patch.status_code == 400

    # 2. Invalid extension (.exe), spoofed PDF signature, empty file, oversized file rejected
    bad_ext = client.post(
        f"/api/course-proposals/{p_id}/documents",
        files=[("files", ("malware.exe", b"MZ1234", "application/pdf"))],
        headers=auth_headers["student_101"],
    )
    assert bad_ext.status_code == 400

    bad_sig = client.post(
        f"/api/course-proposals/{p_id}/documents",
        files=[("files", ("fake.pdf", b"NOT_A_PDF", "application/pdf"))],
        headers=auth_headers["student_101"],
    )
    assert bad_sig.status_code == 400

    empty_up = client.post(
        f"/api/course-proposals/{p_id}/documents",
        files=[("files", ("empty.pdf", b"", "application/pdf"))],
        headers=auth_headers["student_101"],
    )
    assert empty_up.status_code == 400

    oversize_up = client.post(
        f"/api/course-proposals/{p_id}/documents",
        files=[("files", ("huge.pdf", b"%PDF-1.4" + b"0" * (30 * 1024 * 1024), "application/pdf"))],
        headers=auth_headers["student_101"],
    )
    assert oversize_up.status_code == 413

    # 3. Valid PDF, DOCX, and PPTX uploads succeed
    docx_bytes = _make_minimal_ooxml_bytes("word/document.xml")
    pptx_bytes = _make_minimal_ooxml_bytes("ppt/presentation.xml")
    up_res = client.post(
        f"/api/course-proposals/{p_id}/documents",
        files=[
            ("files", ("syllabus.pdf", b"%PDF-1.4\nCourse Proposal", "application/pdf")),
            (
                "files",
                (
                    "outline.docx",
                    docx_bytes,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                ),
            ),
            (
                "files",
                (
                    "slides.pptx",
                    pptx_bytes,
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                ),
            ),
        ],
        headers=auth_headers["student_101"],
    )
    assert up_res.status_code == 201
    docs = up_res.json()
    assert len(docs) == 3

    # 4. Cross-user document retrieval blocked (403)
    unauth_dl = client.get(
        f"/api/course-proposals/{p_id}/documents/{docs[0]['id']}/download",
        headers=auth_headers["student_200"],
    )
    assert unauth_dl.status_code == 403

    # 5. Student lists own proposals via /me
    me_res = client.get("/api/course-proposals/me", headers=auth_headers["student_101"])
    assert me_res.status_code == 200
    assert any(p["id"] == p_id for p in me_res.json())


def test_reviewer_assignment_email_and_review_actions(client, auth_headers):
    prop = client.post(
        "/api/course-proposals",
        json={
            "title": "Distributed Databases",
            "description": "Consistency, partitioning, and consensus protocols.",
            "subject": "Computer Science",
            "objectives": "Understand Raft, Paxos, and Dynamo-style stores.",
            "planned_content": "Module 1: Replication, Module 2: Sharding",
        },
        headers=auth_headers["student_101"],
    ).json()
    p_id = prop["id"]

    # Assign faculty reviewer & verify email notification triggered
    with patch.object(
        EmailNotificationService,
        "send_faculty_proposal_review_notification",
        return_value={"status": "SENT", "recipient": "rao@jain.ac.in", "review_url": "http://localhost:8080/faculty/proposals/x"},
    ) as email_spy:
        assign_res = client.post(
            f"/api/course-proposals/{p_id}/assign-reviewer",
            json={"faculty_id": "fac_1"},
            headers=auth_headers["admin_user"],
        )
    assert assign_res.status_code == 200
    assert assign_res.json()["faculty_id"] == "fac_1"
    email_spy.assert_called_once()

    # Submit draft -> UNDER_REVIEW
    with patch.object(
        EmailNotificationService,
        "send_faculty_proposal_review_notification",
        return_value={"status": "SENT", "recipient": "rao@jain.ac.in", "review_url": "http://localhost:8080/faculty/proposals/x"},
    ):
        sub_res = client.post(f"/api/course-proposals/{p_id}/submit", headers=auth_headers["student_101"])
    assert sub_res.status_code == 200
    assert sub_res.json()["status"] == "UNDER_REVIEW"
    assert sub_res.json()["submitted_at"] is not None

    # Faculty pending queue & review detail
    pending_res = client.get("/api/course-proposals/reviews/pending", headers=auth_headers["fac_1"])
    assert pending_res.status_code == 200
    assert any(p["id"] == p_id for p in pending_res.json())

    fac_list = client.get("/api/faculty/course-proposals", headers=auth_headers["fac_1"])
    assert fac_list.status_code == 200
    assert any(p["id"] == p_id for p in fac_list.json())

    fac_detail = client.get(f"/api/course-proposals/{p_id}/review", headers=auth_headers["fac_1"])
    assert fac_detail.status_code == 200

    # Unassigned faculty cannot review (403)
    unassigned = client.post(
        f"/api/course-proposals/{p_id}/review",
        json={"decision": "approve", "feedback": "Looks fine"},
        headers=auth_headers["fac_2"],
    )
    assert unassigned.status_code == 403

    # Upload blocked while UNDER_REVIEW (400)
    blocked_up = client.post(
        f"/api/course-proposals/{p_id}/documents",
        files=[("files", ("plan.pdf", b"%PDF-1.4\nPlan", "application/pdf"))],
        headers=auth_headers["student_101"],
    )
    assert blocked_up.status_code == 400

    # Reject without reason -> 422 validation error
    bad_rej = client.post(
        f"/api/course-proposals/{p_id}/review",
        json={"decision": "reject"},
        headers=auth_headers["fac_1"],
    )
    assert bad_rej.status_code == 422

    # Reject with feedback -> 200 REJECTED & student notified
    with patch.object(
        EmailNotificationService,
        "send_student_proposal_decision_notification",
        return_value={"status": "SENT", "recipient": "student101@example.com", "proposal_url": "http://localhost:8080/proposals"},
    ) as student_email_spy:
        rej_res = client.post(
            f"/api/course-proposals/{p_id}/review",
            json={"decision": "reject", "feedback": "Topic duplicates existing CS301 course."},
            headers=auth_headers["fac_1"],
        )
    assert rej_res.status_code == 200
    assert rej_res.json()["status"] == "REJECTED"
    assert "CS301" in rej_res.json()["latest_feedback"]
    assert rej_res.json()["reviewed_at"] is not None
    student_email_spy.assert_called_once()


def test_revision_resubmission_version_history_and_creator_studio_lock(client, auth_headers):
    # 1. Create draft & submit -> UNDER_REVIEW
    prop = client.post(
        "/api/course-proposals",
        json={
            "title": "Cloud Native Systems",
            "description": "Containers, orchestration, and observability.",
            "subject": "Cloud Computing",
            "objectives": "Deploy resilient microservices.",
            "planned_content": "Docker, Kubernetes, Prometheus",
            "content_format": "mixed",
            "faculty_id": "fac_1",
        },
        headers=auth_headers["student_101"],
    ).json()
    p_id = prop["id"]
    assert prop["status"] == "DRAFT"

    with patch.object(
        EmailNotificationService,
        "send_faculty_proposal_review_notification",
        return_value={"status": "SENT", "recipient": "rao@jain.ac.in", "review_url": "http://localhost:8080/faculty/proposals/x"},
    ):
        sub = client.post(f"/api/course-proposals/{p_id}/submit", headers=auth_headers["student_101"])
    assert sub.status_code == 200
    assert sub.json()["status"] == "UNDER_REVIEW"

    # Creator Studio is locked before approval (403)
    access_before = client.get(f"/api/course-proposals/{p_id}/creator-access", headers=auth_headers["student_101"])
    assert access_before.status_code == 200
    assert access_before.json()["can_access_creator_studio"] is False

    course_blocked = client.post(
        "/api/courses",
        json={"proposal_id": p_id, "title": "Unauthorized Draft", "category": "academic", "level": "beginner"},
        headers=auth_headers["student_101"],
    )
    assert course_blocked.status_code == 403

    # 2. Faculty requests changes -> CHANGES_REQUESTED
    with patch.object(
        EmailNotificationService,
        "send_student_proposal_decision_notification",
        return_value={"status": "SENT", "recipient": "student101@example.com", "proposal_url": "http://localhost:8080/proposals"},
    ):
        req_changes = client.post(
            f"/api/course-proposals/{p_id}/review",
            json={"decision": "request_changes", "feedback": "Add security and CI/CD module details."},
            headers=auth_headers["fac_1"],
        )
    assert req_changes.status_code == 200
    assert req_changes.json()["status"] == "CHANGES_REQUESTED"

    # 3. Student updates proposal -> version 2 recorded while version 1 is preserved
    upd = client.patch(
        f"/api/course-proposals/{p_id}",
        json={"planned_content": "Docker, Kubernetes, CI/CD, Security, Prometheus"},
        headers=auth_headers["student_101"],
    )
    assert upd.status_code == 200
    assert upd.json()["current_version"] == 2

    versions = client.get(f"/api/course-proposals/{p_id}/versions", headers=auth_headers["student_101"]).json()
    assert len(versions) == 2
    assert versions[0]["planned_content"] == "Docker, Kubernetes, Prometheus"
    assert "CI/CD" in versions[1]["planned_content"]

    # Student uploads supporting PDF during CHANGES_REQUESTED
    doc_up = client.post(
        f"/api/course-proposals/{p_id}/documents",
        files=[("files", ("revised_syllabus.pdf", b"%PDF-1.4\nRevised", "application/pdf"))],
        headers=auth_headers["student_101"],
    )
    assert doc_up.status_code == 201
    doc_id = doc_up.json()[0]["id"]

    # 4. Student resubmits -> UNDER_REVIEW & email sent
    with patch.object(
        EmailNotificationService,
        "send_faculty_proposal_review_notification",
        return_value={"status": "SENT", "recipient": "rao@jain.ac.in", "review_url": "http://localhost:8080/faculty/proposals/x"},
    ) as resub_email:
        resub = client.post(f"/api/course-proposals/{p_id}/resubmit", headers=auth_headers["student_101"])
    assert resub.status_code == 200
    assert resub.json()["status"] == "UNDER_REVIEW"
    resub_email.assert_called_once()

    # Faculty downloads revised document -> 200 OK
    dl = client.get(f"/api/course-proposals/{p_id}/documents/{doc_id}/download", headers=auth_headers["fac_1"])
    assert dl.status_code == 200
    assert dl.content == b"%PDF-1.4\nRevised"

    # 5. Faculty approves -> APPROVED, review history has 2 entries, Creator Studio unlocked
    with patch.object(
        EmailNotificationService,
        "send_student_proposal_decision_notification",
        return_value={"status": "SENT", "recipient": "student101@example.com", "proposal_url": "http://localhost:8080/proposals"},
    ):
        app_res = client.post(
            f"/api/course-proposals/{p_id}/review",
            json={"decision": "approve", "feedback": "Great improvements, approved."},
            headers=auth_headers["fac_1"],
        )
    assert app_res.status_code == 200
    app_data = app_res.json()
    assert app_data["status"] == "APPROVED"
    # Proposal approval does not automatically grant upload consent.
    assert app_data["linked_permission_id"] is None

    # Student explicitly declares consent through the permission workflow.
    permission_res = client.post(
        "/api/upload-permissions",
        json={
            "faculty_id": "fac_1",
            "title": "Cloud Native Systems",
            "content_type": "academic",
            "format": "pdf",
            "description": "Supporting course material",
            "consent_declared": True,
        },
        headers=auth_headers["student_101"],
    )
    assert permission_res.status_code == 201, permission_res.text
    permission_id = permission_res.json()["id"]

    # Assigned faculty explicitly approves the upload permission.
    permission_approval = client.post(
        f"/api/faculty/upload-permissions/{permission_id}/decision",
        json={
            "decision": "APPROVED",
            "remarks": "Student consent verified.",
        },
        headers=auth_headers["fac_1"],
    )
    assert permission_approval.status_code == 200, permission_approval.text

    # Admin links the approved permission to the approved proposal.
    link_res = client.post(
        f"/api/course-proposals/{p_id}/link-permission",
        json={"permission_id": permission_id},
        headers=auth_headers["admin_user"],
    )
    assert link_res.status_code == 200, link_res.text

    app_data = client.get(
        f"/api/course-proposals/{p_id}",
        headers=auth_headers["student_101"],
    ).json()
    assert app_data["linked_permission_id"] == permission_id

    reviews = client.get(f"/api/course-proposals/{p_id}/reviews", headers=auth_headers["student_101"]).json()
    assert len(reviews) == 2

    # 6. Mismatched proposal_id + permission_id rejected (400)
    mismatch_create = client.post(
        "/api/courses",
        json={
            "proposal_id": p_id,
            "permission_id": "some-other-permission-id",
            "title": "Mismatch Course",
            "category": "academic",
            "level": "beginner",
        },
        headers=auth_headers["student_101"],
    )
    assert mismatch_create.status_code == 400

    # 7. Cross-student cannot use approved proposal (403)
    other_create = client.post(
        "/api/courses",
        json={"proposal_id": p_id, "title": "Stolen Course", "category": "academic", "level": "beginner"},
        headers=auth_headers["student_200"],
    )
    assert other_create.status_code == 403

    # 8. Owner creates the specific course -> 201 Created, and cannot reuse proposal for a 2nd course (409)
    ok_create = client.post(
        "/api/courses",
        json={"proposal_id": p_id, "title": "Cloud Native Systems", "category": "academic", "level": "intermediate"},
        headers=auth_headers["student_101"],
    )
    assert ok_create.status_code == 201
    created_course_id = ok_create.json()["id"]

    reuse_create = client.post(
        "/api/courses",
        json={"proposal_id": p_id, "title": "Second Unauthorized Course", "category": "academic", "level": "beginner"},
        headers=auth_headers["student_101"],
    )
    assert reuse_create.status_code == 409

    # Also blocked when passing permission_id directly without proposal_id
    reuse_via_perm = client.post(
        "/api/courses",
        json={
            "permission_id": app_data["linked_permission_id"],
            "title": "Duplicate Via Permission",
            "category": "academic",
            "level": "beginner",
        },
        headers=auth_headers["student_101"],
    )
    assert reuse_via_perm.status_code == 409

    detail = client.get(f"/api/course-proposals/{p_id}", headers=auth_headers["student_101"]).json()
    assert detail["unlocked_course_id"] == created_course_id


def test_submit_requires_faculty_and_unassigned_visible_in_faculty_queue(
    client, db_session, auth_headers
):
    from app.models.course_proposal import CourseProposal, ProposalStatus

    # 1. Draft without faculty_id cannot be submitted directly
    draft = client.post(
        "/api/course-proposals",
        json={
            "title": "Unassigned Proposal Test",
            "description": "Testing mandatory reviewer assignment on submission.",
            "subject": "Software Engineering",
            "objectives": "Learn clean architecture and testing",
            "planned_content": "Module 1: Architecture, Module 2: Testing",
        },
        headers=auth_headers["student_101"],
    )
    assert draft.status_code == 201
    p_id = draft.json()["id"]

    sub_fail = client.post(f"/api/course-proposals/{p_id}/submit", headers=auth_headers["student_101"])
    assert sub_fail.status_code == 400
    assert "faculty reviewer" in sub_fail.json()["detail"].lower()

    # 2. If an unassigned UNDER_REVIEW proposal exists, faculty queue still surfaces it and allows assignment
    row = db_session.query(CourseProposal).filter(CourseProposal.id == p_id).first()
    row.status = ProposalStatus.UNDER_REVIEW
    db_session.commit()

    queue_res = client.get("/api/course-proposals/reviews/pending", headers=auth_headers["fac_1"])
    assert queue_res.status_code == 200
    assert any(p["id"] == p_id for p in queue_res.json())

    assign_res = client.post(
        f"/api/course-proposals/{p_id}/assign-reviewer",
        json={"faculty_id": "fac_1"},
        headers=auth_headers["fac_1"],
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["faculty_id"] == "fac_1"
