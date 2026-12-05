"""Image uploads stored on a Docker volume and served through the API.

Checks: max 5 MB, extension in {jpg, jpeg, png, webp}, declared content type
matches, and the file's first bytes match the format's magic number. Files are
saved under a random name, so user-supplied file names never touch the disk.
"""
import os
import re
import secrets

from fastapi import UploadFile

from ..config import settings
from ..errors import bad_request

ALLOWED = {
    "image/jpeg": ({".jpg", ".jpeg"}, ".jpg"),
    "image/png": ({".png"}, ".png"),
    "image/webp": ({".webp"}, ".webp"),
}
SAFE_NAME = re.compile(r"^[a-f0-9]{32}\.(jpg|png|webp)$")


def _magic_ok(content_type: str, head: bytes) -> bool:
    if content_type == "image/jpeg":
        return head[:3] == b"\xff\xd8\xff"
    if content_type == "image/png":
        return head[:8] == b"\x89PNG\r\n\x1a\n"
    if content_type == "image/webp":
        return head[:4] == b"RIFF" and head[8:12] == b"WEBP"
    return False


def save_image(file: UploadFile) -> str:
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED:
        raise bad_request("Only JPEG, PNG or WebP images are accepted")
    extensions, stored_ext = ALLOWED[content_type]
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in extensions:
        raise bad_request("File extension does not match the image type")
    data = file.file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise bad_request("Image is larger than 5 MB")
    if not _magic_ok(content_type, data[:16]):
        raise bad_request("File content is not a valid image of the declared type")
    os.makedirs(settings.upload_dir, exist_ok=True)
    name = secrets.token_hex(16) + stored_ext
    with open(os.path.join(settings.upload_dir, name), "wb") as fh:
        fh.write(data)
    return name


def resolve(name: str) -> str | None:
    if not SAFE_NAME.match(name):
        return None
    path = os.path.join(settings.upload_dir, name)
    return path if os.path.isfile(path) else None
