def test_student_can_submit_faculty_verification_request(client, auth_headers):
    response = client.post(
        "/api/faculty-verification-requests",
        json={
            "faculty_name": "Dr. New Faculty",
            "faculty_email": "newfaculty@jain.ac.in",
            "department": "Computer Science",
        },
        headers=auth_headers["student_101"],
    )

    assert response.status_code == 201
    data = response.json()
    assert data["faculty_name"] == "Dr. New Faculty"
    assert data["faculty_email"] == "newfaculty@jain.ac.in"
    assert data["status"] == "PENDING"


def test_only_admin_can_view_verification_requests(client, auth_headers):
    student_response = client.get(
        "/api/admin/faculty-verification-requests",
        headers=auth_headers["student_101"],
    )
    assert student_response.status_code == 403

    admin_response = client.get(
        "/api/admin/faculty-verification-requests",
        headers=auth_headers["admin_user"],
    )
    assert admin_response.status_code == 200


def test_admin_approval_adds_verified_faculty(client, auth_headers, db_session):
    create_response = client.post(
        "/api/faculty-verification-requests",
        json={
            "faculty_name": "Dr. Approval Test",
            "faculty_email": "approvaltest@jain.ac.in",
            "department": "Computer Science",
        },
        headers=auth_headers["student_101"],
    )
    assert create_response.status_code == 201
    request_id = create_response.json()["id"]

    decision_response = client.post(
        f"/api/admin/faculty-verification-requests/{request_id}/decision",
        json={"decision": "APPROVED", "remarks": "Verified by admin"},
        headers=auth_headers["admin_user"],
    )

    assert decision_response.status_code == 200
    assert decision_response.json()["status"] == "APPROVED"

    from app.models.upload_permission import VerifiedFaculty

    faculty = db_session.query(VerifiedFaculty).filter_by(
        email="approvaltest@jain.ac.in"
    ).first()

    assert faculty is not None
    assert faculty.is_active is True
    assert faculty.name == "Dr. Approval Test"


def test_admin_rejection_does_not_add_verified_faculty(client, auth_headers, db_session):
    create_response = client.post(
        "/api/faculty-verification-requests",
        json={
            "faculty_name": "Dr. Rejection Test",
            "faculty_email": "rejectiontest@jain.ac.in",
            "department": "Computer Science",
        },
        headers=auth_headers["student_101"],
    )
    assert create_response.status_code == 201
    request_id = create_response.json()["id"]

    decision_response = client.post(
        f"/api/admin/faculty-verification-requests/{request_id}/decision",
        json={"decision": "REJECTED", "remarks": "Unable to verify"},
        headers=auth_headers["admin_user"],
    )

    assert decision_response.status_code == 200
    assert decision_response.json()["status"] == "REJECTED"

    from app.models.upload_permission import VerifiedFaculty

    faculty = db_session.query(VerifiedFaculty).filter_by(
        email="rejectiontest@jain.ac.in"
    ).first()

    assert faculty is None


def test_duplicate_pending_faculty_request_is_rejected(client, auth_headers):
    payload = {
        "faculty_name": "Dr. Duplicate Test",
        "faculty_email": "duplicate@jain.ac.in",
        "department": "Computer Science",
    }

    first = client.post(
        "/api/faculty-verification-requests",
        json=payload,
        headers=auth_headers["student_101"],
    )
    assert first.status_code == 201

    second = client.post(
        "/api/faculty-verification-requests",
        json=payload,
        headers=auth_headers["student_abc"],
    )
    assert second.status_code == 409


def test_already_verified_faculty_cannot_be_requested(client, auth_headers):
    response = client.post(
        "/api/faculty-verification-requests",
        json={
            "faculty_name": "Dr. Rao",
            "faculty_email": "rao@jain.ac.in",
            "department": "Computer Science",
        },
        headers=auth_headers["student_101"],
    )

    assert response.status_code == 409
