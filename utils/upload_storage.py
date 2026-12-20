"""Shared upload storage utilities for consistent local file handling."""
import hashlib
import io
import os
import uuid
from typing import Iterable, Optional, Set, Tuple

from config import get_settings

settings = get_settings()

# Payment proofs / user uploads are images (occasionally PDFs). Anything else
# (e.g. .html, .svg, .php, .js) must never be written to a web-served directory.
SAFE_IMAGE_EXTENSIONS: Set[str] = {
    ".jpg", ".jpeg", ".png", ".webp", ".gif",
    ".heic", ".heif", ".jfif", ".bmp", ".avif",
}
SAFE_PROOF_EXTENSIONS: Set[str] = SAFE_IMAGE_EXTENSIONS | {".pdf"}
DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB


class UploadValidationError(ValueError):
    """Raised when an uploaded file fails security validation."""


def _safe_extension(filename: Optional[str]) -> str:
    if not filename or "." not in filename:
        return ""
    return "." + filename.rsplit(".", 1)[-1].lower()


def validate_image_magic_bytes(data: bytes, ext: str) -> None:
    """Verify binary file signature matches an actual image format."""
    if len(data) < 4:
        raise UploadValidationError("Uploaded image file is corrupted or too small.")

    ext_l = ext.lower()
    if ext_l in {".jpg", ".jpeg", ".jfif"}:
        if not data.startswith(b"\xff\xd8\xff"):
            raise UploadValidationError("Invalid JPEG image file.")
    elif ext_l == ".png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise UploadValidationError("Invalid PNG image file.")
    elif ext_l == ".gif":
        if not (data.startswith(b"GIF87a") or data.startswith(b"GIF89a")):
            raise UploadValidationError("Invalid GIF image file.")
    elif ext_l == ".webp":
        if len(data) < 12 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
            raise UploadValidationError("Invalid WebP image file.")
    elif ext_l == ".bmp":
        if not data.startswith(b"BM"):
            raise UploadValidationError("Invalid BMP image file.")
    elif ext_l in {".heic", ".heif", ".avif"}:
        if len(data) < 12 or data[4:8] != b"ftyp":
            raise UploadValidationError(f"Invalid {ext_l.lstrip('.').upper()} image file.")


def get_upload_dir(subfolder: str = "") -> str:
    """Return the absolute upload directory path.

    In DEBUG mode, files are saved under the project's static/uploads/ directory
    so FastAPI's /static mount can serve them directly during local development.

    In production, files are saved to /var/www/soundit-uploads/ which is mirrored
    by nginx under the /static/uploads/ location.
    """
    if settings.DEBUG:
        base = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "static", "uploads"))
    else:
        base = "/var/www/soundit-uploads"

    path = os.path.join(base, subfolder) if subfolder else base
    os.makedirs(path, exist_ok=True)
    return path


def save_upload_with_hash(
    upload_file,
    subfolder: str = "",
    *,
    allowed_extensions: Optional[Iterable[str]] = None,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
    prefix: str = "upload",
    require_image_magic: bool = False,
) -> Tuple[str, str]:
    """Validate and persist an uploaded file once, returning (public_url, sha256_hex).

    Reads at most `max_bytes + 1` bytes once (never unbounded), validates extension,
    optional image magic bytes, and security scanner, computes SHA-256 on the validated
    bytes, and writes to a server-generated filename.
    """
    allowed = {str(e).lower() for e in (allowed_extensions or SAFE_PROOF_EXTENSIONS)}
    ext = _safe_extension(getattr(upload_file, "filename", None))
    if ext not in allowed:
        raise UploadValidationError(
            "Unsupported file type. Allowed: " + ", ".join(sorted(allowed))
        )

    stream = upload_file.file
    try:
        stream.seek(0)
    except Exception:
        pass
    data = stream.read(max_bytes + 1)
    try:
        stream.seek(0)
    except Exception:
        pass

    if len(data) > max_bytes:
        raise UploadValidationError(
            f"File too large (max {max_bytes // (1024 * 1024)} MB)"
        )
    if not data:
        raise UploadValidationError("Empty file")

    if require_image_magic or ext in SAFE_IMAGE_EXTENSIONS:
        validate_image_magic_bytes(data, ext)

    # Repack static images via Pillow to strip EXIF/metadata and neutralize embedded payloads
    if ext in {".jpg", ".jpeg", ".jfif", ".png", ".webp", ".bmp"}:
        try:
            from PIL import Image, ImageOps

            with Image.open(io.BytesIO(data)) as img:
                img = ImageOps.exif_transpose(img)
                out = io.BytesIO()
                if ext == ".png":
                    img.save(out, format="PNG", optimize=True)
                elif ext == ".webp":
                    img.save(out, format="WEBP", quality=88)
                else:
                    if img.mode != "RGB":
                        img = img.convert("RGB")
                    img.save(out, format="JPEG", quality=88, optimize=True, progressive=True)
                    ext = ".jpg"
                repacked = out.getvalue()
                if repacked:
                    data = repacked
        except Exception as exc:
            # Fail closed on corrupted non-decodable image bytes when Pillow is available
            try:
                import PIL  # noqa: F401
                raise UploadValidationError("Uploaded image could not be safely decoded.") from exc
            except ImportError:
                pass

    # Content inspection (defence in depth). Failure to load the scanner must not
    # break uploads — extension + size + magic checks above still apply.
    try:
        from security.file_security import FileSecurityScanner

        scanner = FileSecurityScanner()
        report = scanner.scan_file(data, upload_file.filename or f"{prefix}{ext}")
        result_value = getattr(getattr(report, "result", None), "value", "")
        if result_value in ("infected", "blocked_type", "suspicious"):
            raise UploadValidationError(
                f"File rejected: {getattr(report, 'scan_message', 'security scan failed')}"
            )
    except UploadValidationError:
        raise
    except Exception:
        pass

    sha256_hex = hashlib.sha256(data).hexdigest()

    upload_dir = get_upload_dir(subfolder)
    filename = f"{prefix}_{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(upload_dir, filename)
    with open(file_path, "wb") as handle:
        handle.write(data)

    parts = ["static", "uploads"]
    if subfolder:
        parts.extend(p for p in subfolder.strip("/").split("/") if p)
    parts.append(filename)
    return "/" + "/".join(parts), sha256_hex


def save_upload_securely(
    upload_file,
    subfolder: str = "",
    *,
    allowed_extensions: Optional[Iterable[str]] = None,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
    prefix: str = "upload",
    require_image_magic: bool = False,
) -> str:
    """Validate and persist an uploaded file, returning its public URL path."""
    url, _ = save_upload_with_hash(
        upload_file,
        subfolder,
        allowed_extensions=allowed_extensions,
        max_bytes=max_bytes,
        prefix=prefix,
        require_image_magic=require_image_magic,
    )
    return url
