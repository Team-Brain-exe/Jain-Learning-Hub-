import io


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
    return response.json()["id"]


def upload_pdf(client, proposal_id, headers, filename="proposal.pdf"):
    return client.post(
        f"/api/course-proposals/{proposal_id}/documents",
        headers=headers,
        files={
            "files": (
                filename,
                io.BytesIO(b"%PDF-1.4 test proposal document"),
                "application/pdf",
            )
        },
    )


def test_student_can_upload_course_proposal_document(client, auth_headers):
    headers = auth_headers["student_101"]
    proposal_id = create_proposal(client, headers)

    response = upload_pdf(client, proposal_id, headers)

    assert response.status_code == 201, response.text
    data = response.json()
    assert len(data) == 1
    assert data[0]["file_name"] == "proposal.pdf"
    assert data[0]["proposal_id"] == proposal_id


def test_student_can_list_own_course_proposal_documents(client, auth_headers):
    headers = auth_headers["student_101"]
    proposal_id = create_proposal(client, headers)
    upload = upload_pdf(client, proposal_id, headers)
    assert upload.status_code == 201, upload.text

    response = client.get(
        f"/api/course-proposals/{proposal_id}/documents",
        headers=headers,
    )

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["file_name"] == "proposal.pdf"


def test_student_can_download_own_course_proposal_document(client, auth_headers):
    headers = auth_headers["student_101"]
    proposal_id = create_proposal(client, headers)
    upload = upload_pdf(client, proposal_id, headers)
    assert upload.status_code == 201, upload.text
    document_id = upload.json()[0]["id"]

    response = client.get(
        f"/api/course-proposals/{proposal_id}/documents/{document_id}/download",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.content == b"%PDF-1.4 test proposal document"
    assert "attachment" in response.headers.get("content-disposition", "").lower()
    assert response.headers.get("x-content-type-options") == "nosniff"


def test_unrelated_student_cannot_list_course_proposal_documents(client, auth_headers):
    owner_headers = auth_headers["student_101"]
    proposal_id = create_proposal(client, owner_headers)
    upload = upload_pdf(client, proposal_id, owner_headers)
    assert upload.status_code == 201, upload.text

    response = client.get(
        f"/api/course-proposals/{proposal_id}/documents",
        headers=auth_headers["student_abc"],
    )

    assert response.status_code == 403


def test_unassigned_faculty_cannot_download_course_proposal_document(client, auth_headers):
    owner_headers = auth_headers["student_101"]
    proposal_id = create_proposal(client, owner_headers)
    upload = upload_pdf(client, proposal_id, owner_headers)
    assert upload.status_code == 201, upload.text
    document_id = upload.json()[0]["id"]

    response = client.get(
        f"/api/course-proposals/{proposal_id}/documents/{document_id}/download",
        headers=auth_headers["fac_2"],
    )

    assert response.status_code == 403


def test_invalid_course_proposal_document_type_is_rejected(client, auth_headers):
    headers = auth_headers["student_101"]
    proposal_id = create_proposal(client, headers)

    response = client.post(
        f"/api/course-proposals/{proposal_id}/documents",
        headers=headers,
        files={
            "files": (
                "malware.exe",
                io.BytesIO(b"not a permitted document"),
                "application/octet-stream",
            )
        },
    )

    assert response.status_code == 400



