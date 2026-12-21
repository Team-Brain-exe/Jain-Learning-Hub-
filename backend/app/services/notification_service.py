import logging
import os
import re
import smtplib
import ssl
from email.message import EmailMessage
from typing import Any, Dict, List, Tuple
from urllib.parse import quote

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
