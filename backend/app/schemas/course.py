
from datetime import datetime
from typing import List, Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.models.course import CourseLifecycleStatus, MediaType, UploadSessionStatus


# ----------------- UPLOAD CONFIGURATION -----------------

ALLOWED_MIME_TYPES = {
    MediaType.VIDEO: [
        "video/mp4",
        "video/webm",
        "video/quicktime",
    ],
    MediaType.AUDIO: [
        "audio/mpeg",
        "audio/wav",
        "audio/aac",
    ],
    MediaType.PDF: [
        "application/pdf",
    ],
    MediaType.PPT: [
        "application/vnd.ms-powerpoint",
    ],
    MediaType.PPTX: [
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    MediaType.DOCX: [
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    MediaType.IMAGE: [
        "image/jpeg",
        "image/png",
        "image/webp",
    ],
}

# Maximum file sizes:
# Video: 250 MB
# Audio/PDF/PPT/PPTX: 50 MB
# DOCX: 30 MB
# Images: 10 MB

MAX_FILE_SIZE_BYTES = {
    MediaType.VIDEO: 250 * 1024 * 1024,
    MediaType.AUDIO: 50 * 1024 * 1024,
    MediaType.PDF: 50 * 1024 * 1024,
    MediaType.PPT: 50 * 1024 * 1024,
    MediaType.PPTX: 50 * 1024 * 1024,
    MediaType.DOCX: 30 * 1024 * 1024,
    MediaType.IMAGE: 10 * 1024 * 1024,
}


# ----------------- UPLOAD SCHEMAS -----------------

class UploadInitRequest(BaseModel):
    permission_id: str = Field(
        ...,
        description="ID of the approved upload permission",
    )
    course_id: Optional[str] = Field(
        None,
        description="Optional course ID if asset belongs to an existing course draft",
    )
    file_name: str = Field(..., min_length=1, max_length=255)
    file_type: MediaType
    mime_type: str
    file_size_bytes: int = Field(..., gt=0)

    @field_validator("mime_type")
    @classmethod
    def validate_mime(cls, value: str, info):
        file_type = info.data.get("file_type")

        if file_type and file_type in ALLOWED_MIME_TYPES:
            allowed = ALLOWED_MIME_TYPES[file_type]

            if value not in allowed:
                raise ValueError(
                    f"Invalid mime_type '{value}' for file_type "
                    f"'{file_type.value}'. Allowed: {allowed}"
                )

        return value

    @field_validator("file_size_bytes")
    @classmethod
    def validate_size(cls, value: int, info):
        file_type = info.data.get("file_type")

        if file_type and file_type in MAX_FILE_SIZE_BYTES:
            max_limit = MAX_FILE_SIZE_BYTES[file_type]

            if value > max_limit:
                max_mb = max_limit / (1024 * 1024)
                raise ValueError(
                    f"File size exceeds maximum limit of {max_mb:.0f} MB "
                    f"for file_type '{file_type.value}'"
                )

        return value


class UploadInitResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    asset_id: str
    upload_url: str
    storage_key: str
    upload_status: UploadSessionStatus
    expires_in_seconds: int = 3600


class UploadFinalizeRequest(BaseModel):
    permission_id: str = Field(
        ...,
        description="ID of approved permission matching this upload",
    )
    asset_id: str
    client_verified_checksum: Optional[str] = None


class MediaAssetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    course_id: Optional[str]
    uploader_id: str
    permission_id: str
    file_name: str
    file_type: MediaType
    mime_type: str
    file_size_bytes: int
    storage_key: str
    signed_url: Optional[str]
    upload_status: UploadSessionStatus
    created_at: datetime
    updated_at: datetime


# ----------------- COURSE SCHEMAS -----------------

class LessonCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    content: Optional[str] = None
    duration_minutes: int = Field(10, ge=1)
    order_index: int = 0
    media_asset_id: Optional[str] = None


class LessonResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    module_id: str
    title: str
    content: Optional[str]
    duration_minutes: int
    order_index: int
    media_asset_id: Optional[str]


class ModuleCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    order_index: int = 0
    lessons: List[LessonCreate] = Field(default_factory=list)


class ModuleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    course_id: str
    title: str
    description: Optional[str]
    order_index: int
    lessons: List[LessonResponse] = Field(default_factory=list)


class CourseCreateRequest(BaseModel):
    permission_id: Optional[str] = Field(
        None,
        description="ID of approved upload permission",
    )
    proposal_id: Optional[str] = Field(
        None,
        description="ID of an approved course proposal",
    )

    title: str = Field(..., min_length=3, max_length=255)
    description: Optional[str] = None
    category: str = Field(
        "academic",
        description="academic or non-academic",
    )
    level: str = Field(
        "beginner",
        description="beginner, intermediate, advanced",
    )
    thumbnail_url: Optional[str] = None
    modules: List[ModuleCreate] = Field(default_factory=list)

    @field_validator("permission_id", "proposal_id")
    @classmethod
    def validate_reference_ids(cls, value):
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Reference IDs cannot be blank.")

        return value

    @model_validator(mode="after")
    def require_creation_reference(self):
        if not self.permission_id and not self.proposal_id:
            raise ValueError(
                "Either permission_id or proposal_id is required."
            )

        return self


class CourseUpdateRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    level: Optional[str] = None
    thumbnail_url: Optional[str] = None
    modules: Optional[List[ModuleCreate]] = None


class CourseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    creator_id: str
    permission_id: str
    title: str
    slug: str
    description: Optional[str]
    category: str
    level: str
    thumbnail_url: Optional[str]
    status: CourseLifecycleStatus
    faculty_reviewer_id: Optional[str]
    review_remarks: Optional[str]
    created_at: datetime
    updated_at: datetime
    modules: List[ModuleResponse] = Field(default_factory=list)
    has_versioned_lessons: bool = False


# ----------------- ADMIN COURSE REVIEW SCHEMAS -----------------

class AdminCourseReviewQueueItem(BaseModel):
    id: str
    title: str
    slug: str
    category: str
    status: CourseLifecycleStatus
    creator_id: str
    creator_name: Optional[str] = None
    creator_email: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    faculty_reviewer_id: Optional[str] = None
    faculty_reviewer_name: Optional[str] = None
    faculty_reviewer_email: Optional[str] = None
    review_remarks: Optional[str] = None


class AdminReviewerAssignmentRequest(BaseModel):
    reviewer_id: str = Field(..., min_length=1, max_length=50)


class AdminReviewerAssignmentResponse(BaseModel):
    course_id: str
    status: CourseLifecycleStatus
    reviewer_id: str
    reviewer_name: str
    reviewer_email: str
    changed: bool
