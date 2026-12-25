"""Gaps found while re-checking the 0.1.1 release audit."""

import io
import os
import threading
import time
import zipfile
from pathlib import Path
from types import SimpleNamespace

import openpyxl
import pytest
import uvicorn
import xlrd
from fastapi.testclient import TestClient

from app.api.routes import files as files_route
from app.config.settings import get_settings
from app.core.exceptions import AppError
from app.database.migrations import migrate
from app.extractors.csv_extractor import read_csv
from app.main import app, mark_owned_data_directory
from app.models.comparison_models import ComparisonRule, ExtractedFieldValue, ExtractedRecord, ValidationResult
from app.reports import pdf_report_generator
from app.reports.pdf_report_generator import pdf_markup
from app.services import sheet_service
from app.services.validation_service import _compare_rule

SHEET = "xl/worksheets/sheet1.xml"


@pytest.fixture
def data_directory(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "data_directory", tmp_path)
    migrate()
    return tmp_path


def crafted_workbook(path, edit, sheet_part=SHEET):
    book = openpyxl.Workbook()
    book.active.append(["item", "qty"])
    buffer = io.BytesIO()
    book.save(buffer)
    with zipfile.ZipFile(buffer) as source, zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as target:
        for member in source.infolist():
            content = source.read(member)
            if member.filename == SHEET:
                content = edit(content)
            content = content.replace(SHEET.encode(), sheet_part.encode())
            target.writestr(sheet_part if member.filename == SHEET else member.filename, content)
    return path


def test_huge_merged_range_is_read_without_expanding_it(tmp_path):
    merge = b'</sheetData><mergeCells count="1"><mergeCell ref="A1:XFD1048576"/></mergeCells>'
    path = crafted_workbook(tmp_path / "merge.xlsx", lambda xml: xml.replace(b"</sheetData>", merge))
    started = time.monotonic()
    headers, _ = sheet_service.inspect_header(path, "Sheet", 1)
    assert headers == ["item", "item (2)"]
    assert time.monotonic() - started < 10


def test_merge_outside_the_data_is_ignored(tmp_path):
    book = openpyxl.Workbook()
    book.active.append(["item", "qty"])
    book.active.append(["Bolt", 5])
    book.active.merge_cells("F1:G1")
    path = tmp_path / "outside.xlsx"
    book.save(path)
    assert sheet_service.inspect_header(path, "Sheet", 1)[0][:2] == ["item", "qty"]


@pytest.mark.parametrize("sheet_part", [SHEET, "xl/other/data.bin"])
@pytest.mark.parametrize("row", [
    b'<row r="400000"><c><v>1</v></c></row>',
    b'<row r="400000"><c r="A400000"><v>1</v></c></row>',
    b'<row r="999999999"/>',
])
def test_sheet_limits_cannot_be_bypassed(tmp_path, sheet_part, row):
    path = crafted_workbook(tmp_path / "large.xlsx", lambda xml: xml.replace(b"</sheetData>", row + b"</sheetData>"), sheet_part)
    with pytest.raises(AppError) as error:
        sheet_service.inspect_sheets(path)
    assert error.value.code == "SHEET_TOO_LARGE"


def test_hidden_xls_sheet_is_labelled(tmp_path, monkeypatch):
    sheet = SimpleNamespace(nrows=1, ncols=2, visibility=1, row_values=lambda *_: ["item", "qty"])
    book = SimpleNamespace(sheet_names=lambda: ["Secret"], sheet_by_name=lambda _: sheet, release_resources=lambda: None)
    monkeypatch.setattr(xlrd, "open_workbook", lambda *_, **__: book)
    info = sheet_service.inspect_sheets(tmp_path / "old.xls")[0]
    assert info.hidden and info.warnings


def test_csv_with_short_title_row(tmp_path):
    path = tmp_path / "title.csv"
    path.write_text("Quarterly report\nitem,qty,price\nBolt,5,1.50\n", encoding="utf-8")
    assert read_csv(path).iloc[2].tolist() == ["Bolt", "5", "1.50"]
    assert sheet_service.inspect_sheets(path)[0].detected_header_row == 2


def test_csv_column_limit_applies_to_uneven_rows(tmp_path):
    path = tmp_path / "wide.csv"
    path.write_text("title\n" + "," * 600 + "\n", encoding="utf-8")
    with pytest.raises(AppError):
        read_csv(path)


@pytest.mark.parametrize(("existing", "owned"), [([], True), (["logs"], True), (["logs", "clario.sqlite3"], True), (["thesis.docx"], False)])
def test_uninstall_marker_only_claims_clario_folders(tmp_path, existing, owned):
    for name in existing:
        (tmp_path / name).touch()
    mark_owned_data_directory(tmp_path)
    assert (tmp_path / ".clario-data-folder").exists() is owned


def test_pdf_hides_tab_and_carriage_return():
    markup = pdf_markup("a\tb\r\nc")
    assert "U+0009" not in markup and "\r" not in markup and "<br/>" in markup


@pytest.mark.parametrize(("text", "font", "file_name"), [("\ud55c\uae00", "MalgunGothic", "malgun.ttf"), ("\u0e44\u0e17\u0e22", "LeelawadeeUI", "LeelawUI.ttf")])
def test_pdf_uses_windows_fonts_for_korean_and_thai(tmp_path, text, font, file_name):
    if not (Path(os.environ.get("WINDIR", "")) / "Fonts" / file_name).is_file():
        pytest.skip(f"{file_name} is not installed")
    assert pdf_markup(text) == f'<font name="{font}">{text}</font>'
    result = ValidationResult(id="s", project_name=text, preset="custom_comparison_builder", created_at="2026-01-01T00:00:00Z", total_selected_rows=0)
    path = pdf_report_generator.PdfReportGenerator().generate(result, tmp_path / "report.pdf")
    assert path.read_bytes().startswith(b"%PDF")


def test_pdf_shows_codes_when_a_windows_font_is_missing(monkeypatch):
    monkeypatch.setattr(pdf_report_generator, "SYSTEM_FONTS", (("Missing", "not-a-font.ttf", ((0xAC00, 0xD7A3),)),))
    assert "[U+D55C]" in pdf_markup("\ud55c")


def _record(side: str, row: int, key: str) -> ExtractedRecord:
    value = ExtractedFieldValue(field_id=side, field_name="key", display_name="Key", field_type="text", column_letter="A", raw_value=key, normalized_value=key)
    return ExtractedRecord(source_file_id=side, source_file_name=side, data_source_id=side, data_source_name=side, sheet_name="S", excel_row_number=row, field_values={side: value}, raw_row={}, extraction_issues=[])


def test_unmatched_rows_pair_by_row_number():
    rule = ComparisonRule(
        id="r", rule_name="r", rule_type="compare_values", severity="high", strictness="exact", match_strategy="by_exact_text_field",
        left_data_source_id="L", right_data_source_id="R", left_match_field_ids=["L"], right_match_field_ids=["R"],
    )
    records = [_record("L", 2, "a"), _record("L", 3, "b"), _record("R", 3, "x"), _record("R", 3, "y"), _record("R", 4, "")]
    found = [(item.left_row_number, item.right_row_number, item.actual_value) for item in _compare_rule(rule, [], records)]
    assert found == [(3, 3, "x"), (2, None, "Blank"), (None, 3, "Blank")]


def test_removing_a_file_deletes_its_working_copy(data_directory):
    client = TestClient(app)
    uploaded = client.post("/api/v1/files/upload", files=[("files", ("a.csv", b"item,qty\na,1\n"))]).json()[0]
    sessions = [
        client.post("/api/v1/validation/sessions/draft", json={"project_name": name, "uploaded_file_ids": [uploaded["id"]]}).json()["id"]
        for name in ("One", "Two")
    ]
    working = get_settings().upload_directory
    assert client.delete(f"/api/v1/validation/sessions/{sessions[0]}/files/{uploaded['id']}").status_code == 204
    assert list(working.iterdir()), "still used by the second session"
    assert client.delete(f"/api/v1/validation/sessions/{sessions[1]}/files/{uploaded['id']}").status_code == 204
    assert list(working.iterdir()) == []


def test_health_answers_while_a_file_is_parsed(data_directory, monkeypatch):
    import httpx

    entered, release = threading.Event(), threading.Event()

    def slow_inspect(_):
        entered.set()
        release.wait(20)
        return []

    monkeypatch.setattr(files_route, "inspect_sheets", slow_inspect)
    server = uvicorn.Server(uvicorn.Config(app, port=0, log_level="error", lifespan="off"))
    threading.Thread(target=server.run, daemon=True).start()
    while not server.started:
        time.sleep(0.05)
    url = f"http://127.0.0.1:{server.servers[0].sockets[0].getsockname()[1]}"
    upload = threading.Thread(target=lambda: httpx.post(f"{url}/api/v1/files/upload", files=[("files", ("a.csv", b"a,b\n1,2\n"))], timeout=30))
    upload.start()
    try:
        assert entered.wait(15)
        assert httpx.get(f"{url}/health", timeout=10).status_code == 200
    finally:
        release.set()
        upload.join()
        server.should_exit = True
