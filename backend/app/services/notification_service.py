import logging
import os
import re
import smtplib
import ssl
from email.message import EmailMessage
from typing import Any, Dict, List, Tuple
from datetime import datetime, timezone

from sqlalchemy.orm import Session
from app.models.user import User
from app.models.reviewer_notification import ReviewerNotification
from urllib.parse import quote

from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

_NUMBERED_USER_RE = re.compile(r"^SMTP_USERNAME_(\d+)$")


def _load_smtp_accounts() -> List[Tuple[str, str, str]]:
    """
    Load configured SMTP (username, password, from_email) tuples.
    Supports numbered accounts SMTP_USERNAME_1/SMTP_PASSWORD_1, ...,
    as well as legacy single-account SMTP_USERNAME/SMTP_PASSWORD.
    """
    accounts: List[Tuple[str, str, str]] = []
    default_from = os.getenv("SMTP_FROM_EMAIL", "").strip()

    numbered_indices = sorted(
        int(m.group(1))
        for key in os.environ
        if (m := _NUMBERED_USER_RE.match(key)) is not None
    )

    seen_users = set()
    for idx in numbered_indices:
        username = os.getenv(f"SMTP_USERNAME_{idx}", "").strip()
        password = os.getenv(f"SMTP_PASSWORD_{idx}", "").strip()
        from_email = os.getenv(f"SMTP_FROM_EMAIL_{idx}", "").strip() or username or default_from
        if username and password and from_email and username not in seen_users:
            accounts.append((username, password, from_email))
            seen_users.add(username)

    legacy_user = os.getenv("SMTP_USERNAME", "").strip()
    legacy_pass = os.getenv("SMTP_PASSWORD", "").strip()
    legacy_from = default_from
    if legacy_user and legacy_pass and legacy_from and legacy_user not in seen_users:
        accounts.append((legacy_user, legacy_pass, legacy_from))

    return accounts


def _send_email_with_failover(
    *,
    to_email: str,
    subject: str,
    body_text: str,
    context_label: str,
) -> bool:
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    accounts = _load_smtp_accounts()

    if not smtp_host or not to_email or not accounts:
        logger.error("%s: SMTP configuration incomplete", context_label)
        return False

    for smtp_username, smtp_password, from_email in accounts:
        message = EmailMessage()
        message["From"] = from_email
        message["To"] = to_email
        message["Subject"] = subject
        message.set_content(body_text)

        try:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                server.starttls(context=ssl.create_default_context())
                server.login(smtp_username, smtp_password)
                refused = server.send_message(message)
                if isinstance(refused, dict) and refused:
                    raise RuntimeError("SMTP recipient refused")
            return True
        except Exception as exc:
            logger.error(
                "%s delivery failed using %s: %s",
                context_label,
                smtp_username,
                type(exc).__name__,
            )

    return False


class EmailNotificationService:
    @staticmethod
    def send_faculty_upload_request_notification(
        faculty_email: str,
        faculty_name: str,
        student_name: str,
        request_id: str,
        title: str,
        content_type: str,
        description: str,
    ) -> Dict[str, Any]:
        raw_frontend_url = os.getenv("FRONTEND_BASE_URL")
        frontend_url = (
            raw_frontend_url if raw_frontend_url is not None else "http://localhost:8080"
        ).strip().rstrip("/")
        review_url = (
            f"{frontend_url}/faculty/consent/"
            f"{quote(str(request_id), safe='')}"
        )

        if not frontend_url:
            logger.error("Faculty email notification: FRONTEND_BASE_URL missing")
            return {
                "status": "FAILED",
                "recipient": faculty_email,
                "review_url": review_url,
            }

        body_text = (
            f"Dear {faculty_name},\n\n"
            f"A student has requested permission to upload content "
            f"to JAIN Learning Hub.\n\n"
            f"Student: {student_name}\n"
            f"Title: {title}\n"
            f"Content Type: {content_type}\n"
            f"Description: {description}\n\n"
            f"Review the request:\n{review_url}\n\n"
            f"Please sign in with your faculty account to approve "
            f"or reject this request.\n"
            f"Opening the link does not approve the request.\n\n"
            f"JAIN Learning Hub"
        )

        sent = _send_email_with_failover(
            to_email=faculty_email,
            subject="JAIN Learning Hub - Upload Permission Request",
            body_text=body_text,
            context_label=f"Faculty email notification (request_id={request_id})",
        )
        if sent:
            logger.info(
                "Faculty upload request email submitted successfully: request_id=%s",
                request_id,
            )
            return {
                "status": "SENT",
                "recipient": faculty_email,
                "review_url": review_url,
            }

        return {
            "status": "FAILED",
            "recipient": faculty_email,
            "review_url": review_url,
        }

    @staticmethod
    def send_faculty_course_review_notification(
        faculty_email: str,
        faculty_name: str,
        student_name: str,
        course_id: str,
        course_title: str,
        student_message: str = "",
    ) -> Dict[str, Any]:
        raw_frontend_url = os.getenv("FRONTEND_BASE_URL")
        frontend_url = (
            raw_frontend_url if raw_frontend_url is not None else "http://localhost:8080"
        ).strip().rstrip("/")

        review_url = (
            f"{frontend_url}/faculty/review/"
            f"{quote(str(course_id), safe='')}"
        )

        result = {
            "status": "FAILED",
            "recipient": faculty_email,
            "review_url": review_url,
        }

        if not frontend_url:
            logger.error("Course review email: FRONTEND_BASE_URL missing")
            return result

        safe_title = " ".join(course_title.split())
        optional_message = (
            f"Message from student:\n{student_message}\n\n"
            if student_message.strip()
            else ""
        )
        body_text = (
            f"Dear {faculty_name},\n\n"
            f"A student has selected you as the faculty reviewer "
            f"for their course on JAIN Learning Hub.\n\n"
            f"Student: {student_name}\n"
            f"Course: {course_title}\n\n"
            f"{optional_message}"
            f"Please sign in with your authorized faculty account "
            f"to review the submitted course.\n\n"
            f"You can review:\n"
            f"- Uploaded video sessions\n"
            f"- Course modules and lessons\n"
            f"- Supporting learning materials\n"
            f"- Assessments, if available\n"
            f"- AI verification report\n\n"
            f"Sign in and review the course:\n"
            f"{review_url}\n\n"
            f"After reviewing, you may approve the course, "
            f"request modifications, or reject it with feedback.\n\n"
            f"Opening this link does not automatically approve "
            f"the course.\n\n"
            f"Thank you for supporting student-led learning.\n\n"
            f"Regards,\n"
            f"JAIN Learning Hub Team"
        )

        sent = _send_email_with_failover(
            to_email=faculty_email,
            subject=f"JAIN Learning Hub - Course Review Request: {safe_title}",
            body_text=body_text,
            context_label=f"Course review email (course_id={course_id})",
        )
        if sent:
            logger.info(
                "Faculty course review email submitted: course_id=%s",
                course_id,
            )
            return {
                "status": "SENT",
                "recipient": faculty_email,
                "review_url": review_url,
            }

        return result


    @staticmethod
    def notify_assigned_course_reviewer(
        db: Session,
        course,
        student_message: str = "",
    ) -> Dict[str, Any]:
        reviewer_id = course.faculty_reviewer_id

        if not reviewer_id:
            return {"status": "SKIPPED", "reason": "No reviewer assigned"}

        existing = (
            db.query(ReviewerNotification)
            .filter(
                ReviewerNotification.course_id == course.id,
                ReviewerNotification.reviewer_id == reviewer_id,
            )
            .first()
        )

        if existing and existing.status == "SENT":
            return {"status": "ALREADY_SENT"}

        if existing and existing.status == "PENDING":
            return {"status": "PENDING"}

        reviewer = db.query(User).filter(User.id == reviewer_id).first()
        student = db.query(User).filter(User.id == course.creator_id).first()

        if not reviewer or not student:
            return {"status": "FAILED", "reason": "Reviewer or student not found"}

        if not existing:
            existing = ReviewerNotification(
                course_id=course.id,
                reviewer_id=reviewer_id,
                status="PENDING",
            )
            db.add(existing)
        else:
            existing.status = "PENDING"
            existing.error_message = None

        db.commit()

        try:
            result = EmailNotificationService.send_faculty_course_review_notification(
                faculty_email=reviewer.email,
                faculty_name=reviewer.name,
                student_name=student.name,
                course_id=course.id,
                course_title=course.title,
                student_message=student_message,
            )

            if result.get("status") == "SENT":
                existing.status = "SENT"
                existing.sent_at = datetime.now(timezone.utc)
                existing.error_message = None
            else:
                existing.status = "FAILED"
                existing.error_message = "Email delivery failed"

            db.commit()
            return result

        except Exception as exc:
            db.rollback()
            failed_record = (
                db.query(ReviewerNotification)
                .filter(
                    ReviewerNotification.course_id == course.id,
                    ReviewerNotification.reviewer_id == reviewer_id,
                )
                .first()
            )
            if failed_record:
                failed_record.status = "FAILED"
                failed_record.error_message = str(exc)[:500]
                db.commit()

            logger.exception(
                "Reviewer notification failed for course %s",
                course.id,
            )
            return {"status": "FAILED", "reason": str(exc)}
