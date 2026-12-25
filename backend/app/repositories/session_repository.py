import json
import shutil
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, cast
from uuid import uuid4

from app.core.paths import atomic_write_text
from app.config.settings import from_stored_path, get_settings, to_stored_path
from app.database.connection import database
from app.models.comparison_models import PresetType
from app.models.validation_models import ValidationRequest, ValidationResult
from app.repositories.report_repository import ReportRepository
from app.services.file_service import discard_upload, persist_file, restore_persisted_file
from app.services.session_storage_service import ensure_session_directory, read_result_file, read_session_files, read_setup_file, write_session_files
from app.services.sheet_service import inspect_sheets


class SessionRepository:
    @staticmethod
    def _unique_file_ids(file_ids: list[str] | None) -> list[str]:
        seen: set[str] = set()
        unique_ids: list[str] = []
        for file_id in file_ids or []:
            normalized = str(file_id).strip()
            if not normalized or normalized in seen:
                continue
            seen.add(normalized)
            unique_ids.append(normalized)
        return unique_ids

    @staticmethod
    def _unique_file_metadata(files: list[dict[str, Any]]) -> list[dict[str, Any]]:
        seen: set[str] = set()
        unique_files: list[dict[str, Any]] = []
        for item in files:
            file_id = str(item.get("id") or "").strip()
            if not file_id or file_id in seen:
                continue
            seen.add(file_id)
            unique_files.append(item)
        return unique_files

    @staticmethod
    def _session_directory_path(raw_path: str | None) -> Path | None:
        if raw_path in (None, ""):
            return None
        path = from_stored_path(raw_path).resolve()
        if get_settings().sessions_directory.resolve() not in path.parents:
            raise ValueError("The saved session path is outside Clario's sessions directory.")
        return path

    def _referenced_file_ids(self, connection: sqlite3.Connection) -> set[str]:
        return {
            str(item.get("id"))
            for row in connection.execute("SELECT session_path FROM sessions").fetchall()
            if (directory := self._session_directory_path(row["session_path"])) is not None
            for item in read_session_files(directory)
        }

    def create_draft(
        self,
        project_name: str,
        preset: PresetType | str | None = None,
        file_names: list[str] | None = None,
        uploaded_file_ids: list[str] | None = None,
    ) -> dict[str, Any]:
        name = (project_name or "New session").strip() or "New session"
        valid_presets = {
            "reference_vs_copied",
            "reference_bidder_abstract",
            "generic_two_file",
            "custom_comparison_builder",
        }
        mode = cast(PresetType, preset if isinstance(preset, str) and preset in valid_presets else "custom_comparison_builder")
        session_id = uuid4().hex
        created_at = datetime.now(timezone.utc).isoformat()
        session_directory = ensure_session_directory(name, session_id)
        persisted_files = []
        for file_id in self._unique_file_ids(uploaded_file_ids):
            persisted_files.append(persist_file(file_id, session_directory / "uploads"))

        persisted_names = [str(item["name"]) for item in persisted_files]
        final_file_names = file_names or persisted_names
        if len(persisted_names) > len(final_file_names):
            final_file_names = persisted_names
        elif persisted_names and final_file_names != persisted_names:
            final_file_names = [*persisted_names, *[item for item in final_file_names if item not in persisted_names]]

        request = ValidationRequest(project_name=name, preset=mode, data_sources=[], rules=[])
        result = ValidationResult(
            id=session_id,
            project_name=name,
            preset=mode,
            created_at=created_at,
            file_names=final_file_names,
            total_selected_rows=0,
            data_sources=[],
            extracted_records=[],
            rule_summaries=[],
            discrepancies=[],
            breakdown={},
        )
        write_session_files(session_directory, result, request, persisted_files)
        with database() as connection:
            connection.execute(
                "INSERT OR REPLACE INTO sessions(id,project_name,mode,file_names,discrepancy_count,created_at,result_payload,request_payload,session_path) VALUES(?,?,?,?,?,?,?,?,?)",
                (
                    session_id,
                    name,
                    mode,
                    json.dumps(result.file_names),
                    0,
                    created_at,
                    result.model_dump_json(),
                    request.model_dump_json(),
                    to_stored_path(session_directory),
                ),
            )
        return {"id": session_id, "project_name": name, "status": "created"}

    def add_file(self, session_id: str, file_id: str) -> dict[str, Any] | None:
        """Persist a newly uploaded working file into an already-open session."""
        with database() as connection:
            row = connection.execute(
                "SELECT result_payload, request_payload, file_names, session_path FROM sessions WHERE id = ? LIMIT 1",
                (session_id,),
            ).fetchone()
            if row is None:
                return None

            session_path = self._session_directory_path(row["session_path"])
            if session_path is None:
                project_name = "Saved session"
                result_payload = json.loads(row["result_payload"]) if row["result_payload"] else {}
                project_name = str(result_payload.get("project_name") or project_name)
                session_path = ensure_session_directory(project_name, session_id)

            persisted = persist_file(file_id, session_path / "uploads")
            metadata_path = session_path / "session.json"
            metadata: dict[str, Any] = {}
            if metadata_path.exists():
                try:
                    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    metadata = {}

            persisted_files = self._unique_file_metadata([item for item in metadata.get("files", []) if isinstance(item, dict)])
            persisted_files = [item for item in persisted_files if str(item.get("id")) != file_id]
            persisted_files.append(persisted)
            file_names = [str(item.get("name")) for item in persisted_files if item.get("name")]

            metadata["id"] = session_id
            metadata["project_name"] = metadata.get("project_name") or "Saved session"
            metadata["file_names"] = file_names
            metadata["files"] = persisted_files
            atomic_write_text(metadata_path, json.dumps(metadata, indent=2))

            result_payload = json.loads(row["result_payload"]) if row["result_payload"] else None
            if result_payload is not None:
                result_payload["file_names"] = file_names
                result_payload["data_sources"] = [
                    source for source in result_payload.get("data_sources", [])
                    if source.get("file_id") in {str(item.get("id")) for item in persisted_files}
                ]
                atomic_write_text((session_path / "result.json"), json.dumps(result_payload, indent=2))

            request_payload = json.loads(row["request_payload"]) if row["request_payload"] else None
            if request_payload is not None:
                request_payload["data_sources"] = [
                    source for source in request_payload.get("data_sources", [])
                    if source.get("file_id") in {str(item.get("id")) for item in persisted_files}
                ]
                atomic_write_text((session_path / "setup.json"), json.dumps(request_payload, indent=2))

            connection.execute(
                "UPDATE sessions SET file_names = ?, result_payload = ?, request_payload = ?, session_path = ? WHERE id = ?",
                (
                    json.dumps(file_names),
                    json.dumps(result_payload) if result_payload is not None else row["result_payload"],
                    json.dumps(request_payload) if request_payload is not None else row["request_payload"],
                    to_stored_path(session_path),
                    session_id,
                ),
            )
            return persisted

    def save(
        self,
        result: ValidationResult,
        file_names: list[str],
        request: ValidationRequest | None = None,
    ) -> None:
        with database() as connection:
            existing = connection.execute("SELECT session_path FROM sessions WHERE id = ? LIMIT 1", (result.id,)).fetchone()
            existing_path = str(existing["session_path"]) if existing and existing["session_path"] else None
            session_directory = ensure_session_directory(result.project_name, result.id, existing_path)
            # Keep files already saved with the session (e.g. uploaded but not mapped to a source yet);
            # a run only adds the files its data sources use.
            persisted_files = self._unique_file_metadata(read_session_files(session_directory))
            for source in request.data_sources if request else []:
                if any(item["id"] == source.file_id for item in persisted_files):
                    continue
                persisted_files.append(persist_file(source.file_id, session_directory / "uploads"))
            write_session_files(session_directory, result, request, persisted_files)
            connection.execute(
                "INSERT OR REPLACE INTO sessions(id,project_name,mode,file_names,discrepancy_count,created_at,result_payload,request_payload,session_path) VALUES(?,?,?,?,?,?,?,?,?)",
                (
                    result.id,
                    result.project_name,
                    result.preset,
                    json.dumps(file_names),
                    len(result.discrepancies),
                    result.created_at,
                    result.model_dump_json(),
                    request.model_dump_json() if request else None,
                    to_stored_path(session_directory),
                ),
            )

    def list_recent(self, limit: int = 10) -> list[dict[str, Any]]:
        with database() as connection:
            rows = connection.execute("SELECT * FROM sessions ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()

        sessions: list[dict[str, Any]] = []
        report_repository = ReportRepository()
        for row in rows:
            item = dict(row)
            try:
                item["file_names"] = json.loads(item.get("file_names") or "[]")
            except json.JSONDecodeError:
                item["file_names"] = []
            latest_report = report_repository.latest_info_for_session(str(item["id"]))
            item["has_report"] = latest_report is not None
            item["latest_report_filename"] = latest_report["filename"] if latest_report else None
            item["can_reopen"] = bool(item.get("result_payload") or item.get("session_path"))
            item["can_continue_setup"] = bool(item.get("request_payload") or item.get("session_path"))
            item.pop("result_payload", None)
            item.pop("request_payload", None)
            item.pop("session_path", None)
            sessions.append(item)
        return sessions

    def rename(self, session_id: str, project_name: str) -> bool:
        with database() as connection:
            row = connection.execute(
                "SELECT result_payload, request_payload, session_path FROM sessions WHERE id = ? LIMIT 1",
                (session_id,),
            ).fetchone()
            if row is None:
                return False

            result_payload = json.loads(row["result_payload"]) if row["result_payload"] else None
            request_payload = json.loads(row["request_payload"]) if row["request_payload"] else None
            if result_payload:
                result_payload["project_name"] = project_name
            if request_payload:
                request_payload["project_name"] = project_name

            connection.execute(
                "UPDATE sessions SET project_name = ?, result_payload = ?, request_payload = ? WHERE id = ?",
                (
                    project_name,
                    json.dumps(result_payload) if result_payload else None,
                    json.dumps(request_payload) if request_payload else None,
                    session_id,
                ),
            )

            session_path = self._session_directory_path(row["session_path"])
            if session_path and session_path.exists() and session_path.is_dir():
                metadata_path = session_path / "session.json"
                result_path = session_path / "result.json"
                setup_path = session_path / "setup.json"
                if metadata_path.exists():
                    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
                    metadata["project_name"] = project_name
                    atomic_write_text(metadata_path, json.dumps(metadata, indent=2))
                if result_path.exists() and result_payload:
                    atomic_write_text(result_path, json.dumps(result_payload, indent=2))
                if setup_path.exists() and request_payload:
                    atomic_write_text(setup_path, json.dumps(request_payload, indent=2))
            return True

    def delete(self, session_id: str) -> bool:
        with database() as connection:
            row = connection.execute("SELECT session_path FROM sessions WHERE id = ? LIMIT 1", (session_id,)).fetchone()
            if row is None:
                return False

            session_path = self._session_directory_path(row["session_path"])
            deleted_files = read_session_files(session_path) if session_path else []
            if session_path:
                sessions_root = get_settings().sessions_directory.resolve()
                if sessions_root not in session_path.parents:
                    raise ValueError("The saved session path is outside the sessions directory.")
                if session_path.exists():
                    shutil.rmtree(session_path)

            connection.execute("DELETE FROM reports WHERE session_id = ?", (session_id,))
            cursor = connection.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
            referenced = self._referenced_file_ids(connection)
            deleted = cursor.rowcount > 0
        for item in deleted_files:
            file_id = str(item.get("id", ""))
            if file_id and file_id not in referenced:
                discard_upload(file_id)
        return deleted

    def remove_file(self, session_id: str, file_id: str) -> bool:
        with database() as connection:
            row = connection.execute(
                "SELECT result_payload, request_payload, file_names, session_path FROM sessions WHERE id = ? LIMIT 1",
                (session_id,),
            ).fetchone()
            if row is None:
                return False

            result_payload = json.loads(row["result_payload"]) if row["result_payload"] else None
            request_payload = json.loads(row["request_payload"]) if row["request_payload"] else None
            session_path = self._session_directory_path(row["session_path"])
            metadata: dict[str, Any] | None = None
            persisted_files: list[dict[str, Any]] = []

            if session_path and session_path.exists() and session_path.is_dir():
                metadata_path = session_path / "session.json"
                if metadata_path.exists():
                    try:
                        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
                    except (OSError, json.JSONDecodeError):
                        metadata = None
                if metadata and isinstance(metadata.get("files"), list):
                    persisted_files = self._unique_file_metadata([item for item in metadata["files"] if isinstance(item, dict)])

            removed_file = next((item for item in persisted_files if str(item.get("id")) == str(file_id)), None)
            removed_name = str(removed_file.get("name")) if removed_file and removed_file.get("name") else None

            if removed_file:
                persisted_files = [item for item in persisted_files if str(item.get("id")) != str(file_id)]
                persisted_path = removed_file.get("path")
                if persisted_path:
                    path = from_stored_path(persisted_path).resolve()
                    # session.json is an editable file; only delete inside this session's folder.
                    if session_path and session_path in path.parents and path.is_file():
                        path.unlink()

            if metadata is not None:
                metadata["files"] = persisted_files
                metadata["file_names"] = [str(item.get("name")) for item in persisted_files if item.get("name")]
                metadata_path = session_path / "session.json" if session_path else None
                if metadata_path:
                    atomic_write_text(metadata_path, json.dumps(metadata, indent=2))

            if result_payload is not None:
                result_payload["file_names"] = [name for name in list(result_payload.get("file_names") or []) if not removed_name or name != removed_name]
                result_payload["data_sources"] = [source for source in list(result_payload.get("data_sources") or []) if source.get("file_id") != file_id]

            removed_source_ids: set[str] = set()
            if request_payload is not None and isinstance(request_payload, dict):
                sources = list(request_payload.get("data_sources") or [])
                removed_source_ids = {str(source.get("id")) for source in sources if source.get("file_id") == file_id}
                request_payload["data_sources"] = [source for source in sources if source.get("file_id") != file_id]
                if isinstance(request_payload.get("rules"), list) and removed_source_ids:
                    request_payload["rules"] = [rule for rule in request_payload["rules"] if str(rule.get("left_data_source_id")) not in removed_source_ids and str(rule.get("right_data_source_id")) not in removed_source_ids]

            if session_path and session_path.exists() and session_path.is_dir():
                result_path = session_path / "result.json"
                setup_path = session_path / "setup.json"
                if result_path.exists() and result_payload is not None:
                    atomic_write_text(result_path, json.dumps(result_payload, indent=2))
                if setup_path.exists() and request_payload is not None:
                    atomic_write_text(setup_path, json.dumps(request_payload, indent=2))

            remaining_names = list(result_payload.get("file_names") or []) if result_payload is not None else []
            connection.execute(
                "UPDATE sessions SET file_names = ?, result_payload = ?, request_payload = ? WHERE id = ?",
                (
                    json.dumps(remaining_names),
                    json.dumps(result_payload) if result_payload is not None else None,
                    json.dumps(request_payload) if request_payload is not None else None,
                    session_id,
                ),
            )
            if removed_file and str(file_id) not in self._referenced_file_ids(connection):
                discard_upload(str(file_id))
            return removed_file is not None or removed_name is not None

    def get_session_directory(self, session_id: str) -> Path | None:
        with database() as connection:
            row = connection.execute("SELECT session_path FROM sessions WHERE id = ? LIMIT 1", (session_id,)).fetchone()
        if row is None or not row["session_path"]:
            return None
        directory = self._session_directory_path(row["session_path"])
        return directory if directory and directory.exists() and directory.is_dir() else None

    def get_state(self, session_id: str) -> dict[str, Any] | None:
        with database() as connection:
            row = connection.execute(
                "SELECT result_payload, request_payload, session_path FROM sessions WHERE id = ? LIMIT 1",
                (session_id,),
            ).fetchone()

        if row is None:
            return None

        directory = self._session_directory_path(row["session_path"])
        result = ValidationResult.model_validate_json(row["result_payload"]) if row["result_payload"] else None
        request = ValidationRequest.model_validate_json(row["request_payload"]) if row["request_payload"] else None

        if result is None and directory:
            result = read_result_file(directory)
        if request is None and directory:
            request = read_setup_file(directory)

        if result is None:
            return None
        files = []
        for item in self._unique_file_metadata(read_session_files(directory)) if directory else []:
            try:
                file_id = str(item["id"])
                name = str(item["name"])
                path = str(item["path"])
                size = int(item["size"])
                restore_persisted_file(file_id, name, path, size)
                file_path = from_stored_path(path)
                files.append({"id": file_id, "name": name, "extension": file_path.suffix.lower(), "size": size, "sheets": inspect_sheets(file_path)})
            except (KeyError, TypeError, ValueError, OSError):
                continue
        return {"result": result, "request": request, "files": files}
