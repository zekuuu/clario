import json
import re
import shutil
from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile

from app.config.constants import MAX_FILE_SIZE_BYTES, SUPPORTED_FILE_EXTENSIONS
from app.core.paths import atomic_write_text
from app.config.settings import from_stored_path, get_settings, to_stored_path
from app.core.exceptions import AppError, UnsupportedFileError

_files: dict[str, tuple[str, Path, int]] = {}
_SAFE_FILE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]+$")


def _safe_name(name: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", Path(name.replace("\\", "/")).name).strip(" .")
    suffix = Path(cleaned).suffix
    return (cleaned[:180 - len(suffix)].rstrip(" .") + suffix if len(cleaned) > 180 else cleaned) or "uploaded-file"


def _metadata_path(file_id: str) -> Path:
    if not _SAFE_FILE_ID_PATTERN.fullmatch(file_id) or len(file_id) > 80:
        raise AppError("Invalid working file identifier.", "FILE_NOT_FOUND", 404)
    return get_settings().upload_directory / f"{file_id}.metadata.json"


def _write_file_metadata(file_id: str, original_name: str, path: Path, size: int) -> None:
    metadata = {
        "id": file_id,
        "original_name": original_name,
        "stored_name": path.name,
        "size": size,
    }
    atomic_write_text(_metadata_path(file_id), json.dumps(metadata))


def _read_file_metadata(file_id: str) -> tuple[str, Path, int] | None:
    metadata_file = _metadata_path(file_id)
    if not metadata_file.exists():
        return None
    try:
        metadata = json.loads(metadata_file.read_text(encoding="utf-8"))
        original_name = _safe_name(str(metadata.get("original_name") or "uploaded-file"))
        stored_name = Path(str(metadata.get("stored_name") or "")).name
        size = int(metadata.get("size") or 0)
    except (OSError, ValueError, TypeError, json.JSONDecodeError):
        return None
    if not stored_name:
        return None
    path = get_settings().upload_directory / stored_name
    if path.resolve().parent != get_settings().upload_directory.resolve() or not path.is_file():
        return None
    result = (original_name, path, size or path.stat().st_size)
    _files[file_id] = result
    return result


def _recover_file_from_disk(file_id: str) -> tuple[str, Path, int] | None:
    if not _SAFE_FILE_ID_PATTERN.fullmatch(file_id):
        return None
    directory = get_settings().upload_directory
    if not directory.exists():
        return None
    for candidate in directory.glob(f"{file_id}.*"):
        if candidate.suffix.lower() not in SUPPORTED_FILE_EXTENSIONS or candidate.resolve().parent != directory.resolve() or not candidate.is_file():
            continue
        result = (candidate.name, candidate, candidate.stat().st_size)
        _files[file_id] = result
        return result
    return None


def _signature_matches(extension: str, content: bytes) -> bool:
    if extension == ".xlsx":
        return content.startswith(b"PK\x03\x04")
    if extension == ".xls":
        return content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")
    return b"\x00" not in content[:4096]


async def save_upload(upload: UploadFile) -> tuple[str, str, Path, int]:
    original_name = _safe_name(upload.filename or "uploaded-file")
    extension = Path(original_name).suffix.lower()
    if extension not in SUPPORTED_FILE_EXTENSIONS:
        raise UnsupportedFileError()
    content = await upload.read(MAX_FILE_SIZE_BYTES + 1)
    if not content or len(content) > MAX_FILE_SIZE_BYTES:
        raise UnsupportedFileError("The file is empty or exceeds the 50 MB limit.")
    if not _signature_matches(extension, content):
        raise UnsupportedFileError(f"{original_name} does not look like a valid {extension} file.")
    identifier = uuid4().hex
    directory = get_settings().upload_directory
    directory.mkdir(parents=True, exist_ok=True)
    destination = directory / f"{identifier}{extension}"
    try:
        destination.write_bytes(content)
        _write_file_metadata(identifier, original_name, destination, len(content))
    except OSError:
        destination.unlink(missing_ok=True)
        _metadata_path(identifier).unlink(missing_ok=True)
        raise
    _files[identifier] = (original_name, destination, len(content))
    return identifier, original_name, destination, len(content)


def get_file(file_id: str) -> tuple[str, Path, int]:
    _metadata_path(file_id)  # validate before any lookup or path construction
    cached = _files.get(file_id)
    if cached is not None and not cached[1].is_file():
        _files.pop(file_id, None)
        cached = None
    result = cached or _read_file_metadata(file_id) or _recover_file_from_disk(file_id)
    if not result:
        raise AppError("The working file is unavailable. Upload it again.", "FILE_NOT_FOUND", 404)
    return result


def persist_file(file_id: str, destination_directory: Path) -> dict[str, str | int]:
    original_name, source, size = get_file(file_id)
    destination_directory.mkdir(parents=True, exist_ok=True)
    destination = destination_directory / f"{file_id}{source.suffix.lower()}"
    if source.resolve() != destination.resolve():
        shutil.copy2(source, destination)
    return {"id": file_id, "name": original_name, "path": to_stored_path(destination), "size": size}


def restore_persisted_file(file_id: str, original_name: str, path: str, size: int) -> tuple[str, Path, int]:
    _metadata_path(file_id)
    resolved = from_stored_path(path).resolve()
    if not resolved.is_relative_to(get_settings().data_directory.resolve()):
        raise AppError("The saved file is outside Clario's data directory.", "FILE_NOT_FOUND", 404)
    restored = (original_name, resolved, size)
    _files[file_id] = restored
    return restored


def discard_upload(file_id: str) -> None:
    _files.pop(file_id, None)
    metadata = _metadata_path(file_id)
    for path in get_settings().upload_directory.glob(f"{file_id}.*"):
        if path.resolve().parent == get_settings().upload_directory.resolve() and path.is_file():
            path.unlink(missing_ok=True)
    metadata.unlink(missing_ok=True)
