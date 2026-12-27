from datetime import timedelta
from app.models.course import Course, Lesson
from app.models.upload_permission import UploadPermission, PermissionStatus
from app.models.lesson_version import LessonVersion
from app.services.lesson_service import publish_due, utcnow


def setup_course(client, db, headers):
    course = Course(creator_id="student_101", permission_id="perm-lw", title="C", slug="c-lw",
                    category="academic", faculty_reviewer_id="fac_1")
    perm = UploadPermission(id="perm-lw", student_id="student_101", faculty_id="fac_1",
                            status=PermissionStatus.APPROVED)
    for column in UploadPermission.__table__.columns:  # fill other required fields
        if not column.nullable and column.default is None and getattr(perm, column.key) is None:
            setattr(perm, column.key, "test")
    db.add_all([perm, course])
    db.commit()
    module = client.post(f"/api/courses/{course.id}/modules", json={"title": "M"}, headers=headers).json()
    return course, module["id"]


def test_lesson_lifecycle(client, db_session, auth_headers):
    me, fac, other = (auth_headers[u] for u in ("student_101", "fac_1", "student_abc"))
    course, module_id = setup_course(client, db_session, me)

    def add(title):
        return client.post(f"/api/modules/{module_id}/lessons",
                           json={"title": title, "content": "v1"}, headers=me).json()

    first, second = add("One"), add("Two")
    lesson_id = first["lesson_id"]
    publish = f"/api/lesson-versions/{first['id']}/publish"
    review = f"/api/lesson-versions/{first['id']}/review"
    learner_titles = lambda: [l["title"] for m in client.get(
        f"/api/courses/{course.id}", headers=other).json().get("modules", []) for l in m["lessons"]]

    assert client.post(publish, headers=me).status_code == 400
    assert client.post(f"/api/lessons/{lesson_id}/submit", headers=me).status_code == 200
    assert client.post(review, json={"decision": "approve"}, headers=me).status_code == 403
    assert client.post(review, json={"decision": "approve"}, headers=fac).status_code == 200
    assert learner_titles() == []  # approved but unpublished
    assert client.post(publish, headers=other).status_code == 403
    assert client.post(publish, headers=me).status_code == 200
    assert learner_titles() == ["One"]  # course is still a draft; lesson Two stays hidden

    edit = client.patch(f"/api/lessons/{lesson_id}", json={"content": "v2"}, headers=me).json()
    assert edit["version_number"] == 2 and edit["status"] == "DRAFT"
    assert db_session.get(Lesson, lesson_id).content == "v1"
    client.post(f"/api/lessons/{lesson_id}/submit", headers=me)
    client.post(f"/api/lesson-versions/{edit['id']}/review", json={"decision": "approve"}, headers=fac)
    when = (utcnow() + timedelta(hours=1)).isoformat() + "Z"
    assert client.post(f"/api/lesson-versions/{edit['id']}/publish",
                       json={"publish_at": when}, headers=me).status_code == 200
    assert publish_due(db_session) == 0
    db_session.get(LessonVersion, edit["id"]).publish_at = utcnow() - timedelta(seconds=1)
    db_session.commit()
    assert publish_due(db_session) == 1
    assert db_session.get(Lesson, lesson_id).content == "v2"
    assert len(client.get(f"/api/lessons/{lesson_id}/versions", headers=me).json()) == 2
    assert client.delete(f"/api/lessons/{lesson_id}", headers=me).status_code == 409
    assert client.delete(f"/api/lessons/{second['lesson_id']}", headers=me).status_code == 204


def test_review_queue_context_utc_times_and_details_save(client, db_session, auth_headers):
    me, fac = auth_headers["student_101"], auth_headers["fac_1"]
    course, module_id = setup_course(client, db_session, me)
    version = client.post(f"/api/modules/{module_id}/lessons",
                          json={"title": "One", "content": "v1"}, headers=me).json()
    client.post(f"/api/lessons/{version['lesson_id']}/submit", headers=me)

    [row] = client.get("/api/lesson-reviews/pending", headers=fac).json()
    assert (row["course_title"], row["module_title"]) == ("C", "M")

    client.post(f"/api/lesson-versions/{version['id']}/review",
                json={"decision": "approve"}, headers=fac)
    scheduled = client.post(f"/api/lesson-versions/{version['id']}/publish",
                            json={"publish_at": "2099-01-01T10:00:00+05:30"}, headers=me).json()
    assert scheduled["publish_at"] == "2099-01-01T04:30:00Z"

    saved = client.patch(f"/api/courses/{course.id}", json={"title": "Renamed"}, headers=me)
    assert saved.status_code == 200
    assert saved.json()["has_versioned_lessons"] is True
