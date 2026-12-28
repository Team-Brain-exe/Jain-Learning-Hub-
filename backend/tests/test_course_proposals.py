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
