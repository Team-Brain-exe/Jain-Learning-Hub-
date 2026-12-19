import uuid
from urllib.parse import quote
import zipfile
from io import BytesIO
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.upload_permission import UploadPermission, PermissionStatus
from app.models.permission_proposal_document import PermissionProposalDocument
from app.core.auth_guards import get_current_user, CurrentUser
from app.services.storage_service import StorageService


router = APIRouter(
    prefix="/api/upload-permissions",
    tags=["Proposal Documents"]
)

ALLOWED_FILES = {
    ".pdf": {"application/pdf"},
    ".ppt": {"application/vnd.ms-powerpoint"},
    ".pptx": {
        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    },
    ".docx": {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    },
}

MAX_FILE_SIZE = 30 * 1024 * 1024
MAX_FILES = 5
def validate_file_signature(extension: str, content: bytes) -> bool:
    if extension == ".pdf":
        return content.startswith(b"%PDF-")

    if extension == ".ppt":
        return content.startswith(bytes.fromhex("D0CF11E0A1B11AE1"))

    if extension in (".pptx", ".docx"):
        try:
            with zipfile.ZipFile(BytesIO(content)) as archive:
                entries = archive.infolist()

                if len(entries) > 500:
                    return False

                total_size = sum(entry.file_size for entry in entries)
                if total_size > 100 * 1024 * 1024:
                    return False

                for entry in entries:
                    if entry.file_size > 0:
                        if entry.compress_size == 0:
                            return False
                        if entry.file_size / entry.compress_size > 100:
                            return False

                names = {entry.filename for entry in entries}

                if "[Content_Types].xml" not in names:
                    return False

                required_file = (
                    "ppt/presentation.xml"
                    if extension == ".pptx"
                    else "word/document.xml"
                )
                return required_file in names

        except (zipfile.BadZipFile, OSError, ZeroDivisionError):
            return False

    return False

def get_authorized_permission(permission_id, user, db):
    permission = db.query(UploadPermission).filter(
        UploadPermission.id == permission_id
    ).first()

    if not permission:
        raise HTTPException(404, "Permission request not found")

    if user.id not in (permission.student_id, permission.faculty_id):
        raise HTTPException(403, "Access denied")

    return permission


@router.post("/{permission_id}/documents")
async def upload_proposal_documents(
    permission_id: str,
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    permission = db.query(UploadPermission).filter(
        UploadPermission.id == permission_id
    ).first()

    if not permission:
        raise HTTPException(404, "Permission request not found")

    if permission.student_id != user.id or user.role != "student":
        raise HTTPException(403, "Only the requesting student can upload proposals")

    if permission.status != PermissionStatus.PENDING:
        raise HTTPException(400, "Proposal uploads are closed for this request")

    if not files or len(files) > MAX_FILES:
        raise HTTPException(400, "Upload between 1 and 5 proposal documents")

    saved_paths = []
    records = []

    try:
        for uploaded in files:
            original_filename = uploaded.filename or ""
            if (
                not original_filename
                or len(original_filename) > 255
                or "/" in original_filename
                or "\\" in original_filename
                or ".." in original_filename
                or any(ord(char) < 32 or ord(char) == 127 for char in original_filename)
            ):
                raise HTTPException(400, "Invalid filename")
            filename = Path(original_filename).name
            extension = Path(filename).suffix.lower()
            mime = uploaded.content_type or ""

            if extension not in ALLOWED_FILES:
                raise HTTPException(400, f"Unsupported file: {filename}")

            if mime not in ALLOWED_FILES[extension]:
                raise HTTPException(400, f"Invalid file type: {filename}")

            content = await uploaded.read(MAX_FILE_SIZE + 1)

            if not content:
                raise HTTPException(400, f"Empty file: {filename}")

            if len(content) > MAX_FILE_SIZE:
                raise HTTPException(413, f"File exceeds 30 MB: {filename}")

            document_id = str(uuid.uuid4())
            safe_name = f"{document_id}_{extension[1:]}"
            storage_key = (
                f"proposals/{permission.student_id}/"
                f"{permission.id}/{safe_name}"
            )

            StorageService.write_object(
                storage_key,
                content,
                MAX_FILE_SIZE
            )

            saved_paths.append(storage_key)

            record = PermissionProposalDocument(
                id=document_id,
                permission_id=permission.id,
                uploader_id=user.id,
                file_name=filename,
                mime_type=mime,
                file_size_bytes=len(content),
                storage_key=storage_key,
            )

            records.append(record)

        db.add_all(records)
        db.commit()

        return {
            "message": "Proposal documents uploaded successfully",
            "documents": [
                {
                    "id": item.id,
                    "file_name": item.file_name,
                    "mime_type": item.mime_type,
                    "file_size_bytes": item.file_size_bytes,
                }
                for item in records
            ],
        }

    except Exception:
        db.rollback()

        for storage_key in saved_paths:
            path = StorageService.resolve_local_path(storage_key)
            if path.exists():
                path.unlink()

        raise


@router.get("/{permission_id}/documents")
def list_proposal_documents(
    permission_id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    permission = get_authorized_permission(permission_id, user, db)

    documents = db.query(PermissionProposalDocument).filter(
        PermissionProposalDocument.permission_id == permission.id
    ).all()

    return [
        {
            "id": item.id,
            "file_name": item.file_name,
            "mime_type": item.mime_type,
            "file_size_bytes": item.file_size_bytes,
            "created_at": item.created_at,
        }
        for item in documents
    ]


@router.get("/{permission_id}/documents/{document_id}")
def download_proposal_document(
    permission_id: str,
    document_id: str,
    db: Session = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    permission = get_authorized_permission(permission_id, user, db)

    document = db.query(PermissionProposalDocument).filter(
        PermissionProposalDocument.id == document_id,
        PermissionProposalDocument.permission_id == permission.id,
    ).first()

    if not document:
        raise HTTPException(404, "Proposal document not found")

    content = StorageService.read_object(document.storage_key)

    return Response(
        content=content,
        media_type=document.mime_type,
        headers={
            "Content-Disposition": (
                f"attachment; filename=\"proposal\"; "
                f"filename*=UTF-8''{quote(document.file_name, safe='')}"
            ),
            "X-Content-Type-Options": "nosniff",
        },
    )




