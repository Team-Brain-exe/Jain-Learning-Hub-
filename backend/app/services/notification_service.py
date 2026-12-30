import logging
import os
import re
import smtplib
import ssl
from email.message import EmailMessage
from typing import Any, Dict, List, Tuple
from datetime import datetime, timezone
from urllib.parse import quote

from sqlalchemy.orm import Session

from app.models.user import User
from app.models.reviewer_notification import ReviewerNotification
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)
_NUMBERED_USER_RE = re.compile(r"^SMTP_USERNAME_(\d+)$")


def _load_smtp_accounts() -> List[Tuple[str, str, str]]:
    accounts: List[Tuple[str, str, str]] = []
    default_from = os.getenv("SMTP_FROM_EMAIL", "").strip()

    numbered_indices = sorted(
        int(match.group(1))
        for key in os.environ
        if (match := _NUMBERED_USER_RE.match(key)) is not None
    )

    seen_users = set()

    for idx in numbered_indices:
        username = os.getenv(f"SMTP_USERNAME_{idx}", "").strip()
        password = os.getenv(f"SMTP_PASSWORD_{idx}", "").strip()
        from_email = (
            os.getenv(f"SMTP_FROM_EMAIL_{idx}", "").strip()
            or username
            or default_from
        )

        if username and password and from_email and username not in seen_users:
            accounts.append((username, password, from_email))
            seen_users.add(username)

    legacy_user = os.getenv("SMTP_USERNAME", "").strip()
    legacy_pass = os.getenv("SMTP_PASSWORD", "").strip()

    if legacy_user and legacy_pass and default_from and legacy_user not in seen_users:
        accounts.append((legacy_user, legacy_pass, default_from))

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
        raw_token: str = None,
    ) -> Dict[str, Any]:
        frontend_url = (
            os.getenv("FRONTEND_BASE_URL", "http://localhost:8080")
            .strip()
            .rstrip("/")
        )

        if raw_token:
            review_url = (
                f"{frontend_url}/faculty/proposal-review/"
                f"{quote(raw_token, safe='')}"
            )
            review_instructions = (
                "You can review and approve or reject this request "
                "without creating an account or signing in.\n"
                "If you already have a faculty account, you can also "
                "manage requests through your faculty dashboard.\n\n"
                "This private link expires after 7 days and can be used "
                "for one decision only."
            )
        else:
            review_url = (
                f"{frontend_url}/faculty/consent/"
                f"{quote(str(request_id), safe='')}"
            )
            review_instructions = (
                "Please sign in with your faculty account to approve "
                "or reject this request.\n"
                "Opening the link does not approve the request."
            )

        result = {
            "status": "FAILED",
            "recipient": faculty_email,
            "review_url": review_url,
        }

        if not frontend_url:
            logger.error("Faculty email notification: FRONTEND_BASE_URL missing")
            return result

        body_text = (
            f"Dear {faculty_name},\n\n"
            f"A student has requested permission to upload content "
            f"to JAIN Learning Hub.\n\n"
            f"Student: {student_name}\n"
            f"Title: {title}\n"
            f"Content Type: {content_type}\n"
            f"Description: {description or 'Not provided'}\n\n"
            f"Review the request:\n{review_url}\n\n"
            f"{review_instructions}\n\n"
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
            result["status"] = "SENT"

        return result

    @staticmethod
    def send_faculty_course_review_notification(
        faculty_email: str,
        faculty_name: str,
        student_name: str,
        course_id: str,
        course_title: str,
        student_message: str = "",
    ) -> Dict[str, Any]:
        frontend_url = (
            os.getenv("FRONTEND_BASE_URL", "http://localhost:8080")
            .strip()
            .rstrip("/")
        )

        review_url = (
            f"{frontend_url}/faculty/review/"
            f"{quote(str(course_id), safe='')}"
        )

        body_text = (
            f"Dear {faculty_name},\n\n"
            f"A course has been submitted for your review on "
            f"JAIN Learning Hub.\n\n"
            f"Student: {student_name}\n"
            f"Course: {course_title}\n"
            f"Student message: {student_message or 'No additional message'}\n\n"
            f"Review the course:\n{review_url}\n\n"
            f"Please sign in with your faculty account to review "
            f"the submission.\n\n"
            f"JAIN Learning Hub"
        )

        sent = _send_email_with_failover(
            to_email=faculty_email,
            subject=f"JAIN Learning Hub - Course Review: {course_title}",
            body_text=body_text,
            context_label=f"Course review email (course_id={course_id})",
        )

        return {
            "status": "SENT" if sent else "FAILED",
            "recipient": faculty_email,
            "review_url": review_url,
        }

    @staticmethod
    def send_faculty_proposal_review_notification(
        faculty_email: str,
        faculty_name: str,
        student_name: str,
        proposal_id: str,
        proposal_title: str,
        student_message: str = "",
        subject: str = "",
        version_number: int = 1,
    ) -> Dict[str, Any]:
        frontend_url = (
            os.getenv("FRONTEND_BASE_URL") or "http://localhost:8080"
        ).strip().rstrip("/")

        review_url = (
            f"{frontend_url}/faculty/proposal/"
            f"{quote(str(proposal_id), safe='')}"
        )

        safe_title = " ".join((proposal_title or "").split())
        safe_subject = " ".join((subject or "").split())
        safe_student_message = (student_message or "").strip()

        body_text = (
            f"Dear {faculty_name},\n\n"
            f"A student has submitted a course proposal "
            f"(version {version_number}) for your review "
            f"on JAIN Learning Hub.\n\n"
            f"Student: {student_name}\n"
            f"Title: {safe_title}\n"
            f"Subject: {safe_subject or 'Not provided'}\n"
            f"Student message: "
            f"{safe_student_message or 'No additional message'}\n\n"
            f"Review the proposal:\n{review_url}\n\n"
            f"Please sign in with your authorized faculty account "
            f"to approve, request changes, or reject this proposal.\n\n"
            f"JAIN Learning Hub"
        )

        sent = _send_email_with_failover(
            to_email=faculty_email,
            subject=f"JAIN Learning Hub - Course Proposal Review: {safe_title}",
            body_text=body_text,
            context_label=f"Course proposal email (proposal_id={proposal_id})",
        )

        return {
            "status": "SENT" if sent else "FAILED",
            "recipient": faculty_email,
            "review_url": review_url,
        }

    @staticmethod
    def send_student_proposal_decision_notification(
        student_email: str,
        student_name: str,
        proposal_id: str,
        proposal_title: str,
        decision: str,
        feedback: str = "",
    ) -> Dict[str, Any]:
        frontend_url = (
            os.getenv("FRONTEND_BASE_URL") or "http://localhost:8080"
        ).strip().rstrip("/")

        proposal_url = f"{frontend_url}/proposals"
        safe_title = " ".join((proposal_title or "").split())
        decision_clean = (decision or "").lower().strip()
        safe_feedback = (feedback or "").strip()

        if decision_clean == "approve":
            email_subject = (
                f"JAIN Learning Hub - Course Proposal Approved: {safe_title}"
            )
            status_line = (
                "Your course proposal has been APPROVED. "
                "Creator Studio access is now unlocked for this course."
            )
        elif decision_clean == "request_changes":
            email_subject = (
                f"JAIN Learning Hub - Changes Requested on Proposal: {safe_title}"
            )
            status_line = (
                "A faculty reviewer has requested changes "
                "on your course proposal."
            )
        elif decision_clean == "reject":
            email_subject = (
                f"JAIN Learning Hub - Course Proposal Rejected: {safe_title}"
            )
            status_line = "Your course proposal was not approved at this time."
        else:
            email_subject = (
                f"JAIN Learning Hub - Course Proposal Decision: {safe_title}"
            )
            status_line = (
                f"Your course proposal decision is: {decision or 'updated'}."
            )

        feedback_block = (
            f"Faculty feedback:\n{safe_feedback}\n\n"
            if safe_feedback
            else ""
        )

        body_text = (
            f"Dear {student_name},\n\n"
            f"{status_line}\n\n"
            f"Proposal: {safe_title}\n\n"
            f"{feedback_block}"
            f"View your proposal:\n{proposal_url}\n\n"
            f"JAIN Learning Hub"
        )

        sent = _send_email_with_failover(
            to_email=student_email,
            subject=email_subject,
            body_text=body_text,
            context_label=(
                f"Student proposal decision email (proposal_id={proposal_id})"
            ),
        )

        return {
            "status": "SENT" if sent else "FAILED",
            "recipient": student_email,
            "proposal_url": proposal_url,
        }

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
