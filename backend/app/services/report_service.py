from pathlib import Path
from threading import Lock
from uuid import uuid4

from app.config.settings import get_settings
from app.models.validation_models import ValidationResult
from app.reports.pdf_report_generator import PdfReportGenerator
from app.repositories.report_repository import ReportRepository
from app.repositories.session_repository import SessionRepository
from app.services.session_storage_service import ensure_session_directory


def next_report_number(report_directory: Path) -> int:
    report_directory.mkdir(parents=True, exist_ok=True)
    highest = 0
    for path in report_directory.glob("report-*.pdf"):
        parts = path.stem.split("-")
        if len(parts) > 1 and parts[1].isdigit():
            highest = max(highest, int(parts[1]))
    return highest + 1


_report_lock = Lock()


def create_pdf(result: ValidationResult) -> Path:
    with _report_lock:
        return _create_pdf(result)


def _create_pdf(result: ValidationResult) -> Path:
    session_directory = SessionRepository().get_session_directory(result.id)
    if session_directory is None:
        session_directory = ensure_session_directory(result.project_name, result.id)
    report_directory = session_directory / "reports"
    report_number = next_report_number(report_directory)
    destination = report_directory / f"report-{report_number}-{result.id[:8]}.pdf"
    temporary = destination.with_name(f".{uuid4().hex}.tmp")
    try:
        PdfReportGenerator().generate(result, temporary)
        temporary.replace(destination)
        try:
            ReportRepository().save(result.id, destination)
        except Exception:
            destination.unlink(missing_ok=True)
            raise
        return destination
    finally:
        temporary.unlink(missing_ok=True)
