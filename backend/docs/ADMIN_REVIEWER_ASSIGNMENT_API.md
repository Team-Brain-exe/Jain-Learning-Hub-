# Admin Reviewer Assignment & Course Review API

## Authentication
Both endpoints require an authenticated admin user. Unauthenticated: 401. Non-admin: 403.

## 1. Review queue

GET /api/courses/admin/review-queue

Returns courses with status SUBMITTED, AI_PROCESSING, or FACULTY_REVIEW by default.

Optional query parameter: status. Allowed values: SUBMITTED, AI_PROCESSING, FACULTY_REVIEW.

Response fields: id, title, slug, category, status, creator_id, creator_name, creator_email, created_at, updated_at, faculty_reviewer_id, faculty_reviewer_name, faculty_reviewer_email, review_remarks.

## 2. Assign or reassign reviewer

PATCH /api/courses/admin/{course_id}/reviewer

Request JSON: {"reviewer_id": "fac_1"}

Reviewer eligibility: active faculty User account, active VerifiedFaculty entry, matching ID and email, and must not be the course creator.

Allowed statuses: SUBMITTED, AI_PROCESSING, FACULTY_REVIEW. Assignment does not change lifecycle status.

Same reviewer assignment is idempotent and returns changed=false. It does not send duplicate notifications.

Notifications are sent only when the course status is FACULTY_REVIEW. No notification is sent for SUBMITTED or AI_PROCESSING.

## Error responses

400 invalid reviewer or self-review; 401 unauthenticated; 403 non-admin; 404 course missing; 409 lifecycle restriction or assignment conflict; 422 invalid request or status filter.

## Existing workflow

Faculty decisions continue through the existing faculty review API. Course publication remains in the existing course-owner/student workflow after faculty approval. No admin publish endpoint is added.
