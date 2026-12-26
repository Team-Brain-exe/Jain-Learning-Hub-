import io

from app.models.upload_permission import UploadPermission, PermissionStatus


def create_pending_request(client, headers):
    payload = {
        "faculty_id": "fac_1",
        "title": "Machine Learning Proposal",
        "content_type": "academic",
        "format": "pdf",
        "description": "Proposal document test",
        "consent_declared": True,
    }
    response = client.post(
        "/api/upload-permissions",
        json=payload,
        headers=headers,
    )
    assert response.status_code == 201
    return response.json()["id"]


def test_student_uploads_proposal_pdf(client, auth_headers):
    permission_id = create_pending_request(
        client, auth_headers["student_101"]
    )

    response = client.post(
        f"/api/upload-permissions/{permission_id}/documents",
        headers=auth_headers["student_101"],
        files={
            "files": (
                "proposal.pdf",
                io.BytesIO(b"%PDF-1.4 test proposal"),
                "application/pdf",
            )
        },
    )

    assert response.status_code == 200
    assert len(response.json()["documents"]) == 1
    assert response.json()["documents"][0]["file_name"] == "proposal.pdf"


def test_assigned_faculty_can_list_and_download_proposal(
    client, auth_headers
):
    permission_id = create_pending_request(
        client, auth_headers["student_101"]
    )

    upload = client.post(
        f"/api/upload-permissions/{permission_id}/documents",
        headers=auth_headers["student_101"],
        files={
            "files": (
                "proposal.pdf",
                io.BytesIO(b"%PDF-1.4 faculty review"),
                "application/pdf",
            )
        },
    )
    assert upload.status_code == 200
    document_id = upload.json()["documents"][0]["id"]

    listing = client.get(
        f"/api/upload-permissions/{permission_id}/documents",
        headers=auth_headers["fac_1"],
    )
    assert listing.status_code == 200
    assert len(listing.json()) == 1

    download = client.get(
        f"/api/upload-permissions/{permission_id}/documents/{document_id}",
        headers=auth_headers["fac_1"],
    )
    assert download.status_code == 200
    assert download.content == b"%PDF-1.4 faculty review"


def test_unrelated_student_cannot_access_proposal_documents(
    client, auth_headers
):
    permission_id = create_pending_request(
        client, auth_headers["student_101"]
    )

    response = client.get(
        f"/api/upload-permissions/{permission_id}/documents",
        headers=auth_headers["student_abc"],
    )
    assert response.status_code == 403


def test_unassigned_faculty_cannot_access_proposal_documents(
    client, auth_headers
):
    permission_id = create_pending_request(
        client, auth_headers["student_101"]
    )

    response = client.get(
        f"/api/upload-permissions/{permission_id}/documents",
        headers=auth_headers["fac_2"],
    )
    assert response.status_code == 403


def test_invalid_proposal_file_type_rejected(client, auth_headers):
    permission_id = create_pending_request(
        client, auth_headers["student_101"]
    )

    response = client.post(
        f"/api/upload-permissions/{permission_id}/documents",
        headers=auth_headers["student_101"],
        files={
            "files": (
                "malware.exe",
                io.BytesIO(b"not a permitted document"),
                "application/octet-stream",
            )
        },
    )
    assert response.status_code == 400


def test_approved_request_rejects_new_proposal_upload(
    client, auth_headers, db_session
):
    permission_id = create_pending_request(
        client, auth_headers["student_101"]
    )

    permission = db_session.query(UploadPermission).filter(
        UploadPermission.id == permission_id
    ).first()
    permission.status = PermissionStatus.APPROVED
    db_session.commit()

    response = client.post(
        f"/api/upload-permissions/{permission_id}/documents",
        headers=auth_headers["student_101"],
        files={
            "files": (
                "late-proposal.pdf",
                io.BytesIO(b"%PDF-1.4 late"),
                "application/pdf",
            )
        },
    )
    assert response.status_code == 400
