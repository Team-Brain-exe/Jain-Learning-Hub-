
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine, SessionLocal

# Database models
from app.models.user import User
from app.models.upload_permission import VerifiedFaculty, UploadPermission
from app.models.permission_proposal_document import PermissionProposalDocument
from app.models.course_proposal import (
    CourseProposal,
    CourseProposalDocument,
    CourseProposalVersion,
    CourseProposalReview,
)
from app.models.faculty_invitation import FacultyInvitation
from app.models.course import Course, Module, Lesson, MediaAsset
from app.models.ai_review import AIReviewJob, AIFinding
from app.models.faculty_verification import FacultyVerificationRequest
from app.models.learning import (
    Enrollment,
    LessonProgress,
    Quiz,
    QuizQuestion,
    QuizAttempt,
)
from app.models.certificate import Certificate
from app.models.reviewer_notification import ReviewerNotification
from app.models.lesson_version import LessonVersion

from app.services.lesson_service import publish_due

# API routers
from app.routers import (
    faculty_verification,
    upload_permissions,
    proposal_documents,
    course_proposals,
    courses,
    uploads,
    learning,
    certificates,
    auth,
    ai_reviews,
    lessons,
)

# Create database tables
Base.metadata.create_all(bind=engine)


# Seed initial verified faculty members for local testing
def seed_initial_faculty():
    db = SessionLocal()

    try:
        if not db.query(VerifiedFaculty).first():
            faculty_members = [
                VerifiedFaculty(
                    id="fac_cs_01",
                    name="Dr. Ramesh Rao",
                    email="ramesh.rao@jainuniversity.ac.in",
                    department="Computer Science & Engineering",
                    is_active=True,
                ),
                VerifiedFaculty(
                    id="fac_ai_02",
                    name="Prof. Sunita Sharma",
                    email="sunita.sharma@jainuniversity.ac.in",
                    department="Artificial Intelligence & Data Science",
                    is_active=True,
                ),
            ]

            db.add_all(faculty_members)
            db.commit()

    finally:
        db.close()


def seed_initial_users():
    db = SessionLocal()

    try:
        from app.core.security import hash_password

        if not db.query(User).first():
            users = [
                User(
                    id="student_101",
                    name="Aarav Sharma",
                    email="student101@example.com",
                    password_hash=hash_password("TestPassword123!"),
                    role="student",
                    is_active=True,
                ),
                User(
                    id="student_creator",
                    name="Ananya Rao",
                    email="creator@demo.jain.edu",
                    password_hash=hash_password("TestPassword123!"),
                    role="student",
                    is_active=True,
                ),
                User(
                    id="fac_cs_01",
                    name="Dr. Ramesh Rao",
                    email="ramesh.rao@jainuniversity.ac.in",
                    password_hash=hash_password("TestPassword123!"),
                    role="faculty",
                    is_active=True,
                ),
                User(
                    id="fac_ai_02",
                    name="Prof. Sunita Sharma",
                    email="sunita.sharma@jainuniversity.ac.in",
                    password_hash=hash_password("TestPassword123!"),
                    role="faculty",
                    is_active=True,
                ),
                User(
                    id="admin_user",
                    name="University Admin",
                    email="admin@demo.jain.edu",
                    password_hash=hash_password("TestPassword123!"),
                    role="admin",
                    is_active=True,
                ),
            ]

            db.add_all(users)
            db.commit()

    except Exception:
        db.rollback()

    finally:
        db.close()


seed_initial_faculty()
seed_initial_users()


def _publish_due_once():
    with SessionLocal() as db:
        publish_due(db)


@asynccontextmanager
async def lifespan(_app):
    async def worker():
        while True:
            try:
                await asyncio.to_thread(_publish_due_once)
            except Exception:
                logging.getLogger(__name__).exception(
                    "Scheduled publishing failed"
                )

            await asyncio.sleep(60)

    task = asyncio.create_task(worker())

    try:
        yield
    finally:
        task.cancel()


# Initialize FastAPI
app = FastAPI(
    lifespan=lifespan,
    title="JAIN FET Learning Hub API",
    version="1.0.0",
    description=(
        "Feature APIs for JAIN FET Learning Hub - "
        "Authentication, Faculty Consent, Course Content & Certification"
    ),
)


# CORS configuration
# Development only: restrict origins before production deployment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Health check
@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "service": "jain-learning-hub-backend",
    }


# Authentication API
app.include_router(auth.router)
app.include_router(faculty_verification.router)


# Faculty consent and proposal APIs
app.include_router(upload_permissions.router)
app.include_router(proposal_documents.router)
app.include_router(course_proposals.router)

# Other application APIs
app.include_router(courses.router)
app.include_router(uploads.router)
app.include_router(learning.router)
app.include_router(certificates.router)
app.include_router(ai_reviews.router)
app.include_router(lessons.router)

# Faculty course proposal APIs
app.include_router(course_proposals.faculty_router)
