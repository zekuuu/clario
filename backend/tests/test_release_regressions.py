import hashlib
import hmac
import io
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from app.config.settings import get_settings
from app.main import app
from app.models.comparison_models import RuleDiscrepancy, ValidationResult
from app.normalizers.number_normalizer import normalize_number
from app.reports.pdf_report_generator import PdfReportGenerator, unicode_cmap
from app.services.sheet_service import clean_headers
from app.services import file_service


def test_header_collision_keeps_all_columns():
    labels = clean_headers(["item", "item", "", "item (2)", "Column 3"])
    assert len({label.casefold() for label in labels}) == 5


@pytest.mark.parametrize(("raw", "expected"), [
    ("1,234.50", Decimal("1234.50")), ("1e3", Decimal("1000")),
    ("10%", Decimal("0.1")), ("\u20b112.25", Decimal("12.25")),
])
def test_strict_numbers(raw, expected):
    assert normalize_number(raw) == expected


@pytest.mark.parametrize("raw", ["1.234,50", "abc123", "NaN", "1,23"])
def test_ambiguous_numbers_rejected(raw):
    with pytest.raises(ValueError):
        normalize_number(raw)


def test_token_and_health_proof(monkeypatch):
    token = "synthetic-test-secret"
    monkeypatch.setattr(get_settings(), "session_token", token)
    client = TestClient(app)
    assert client.get("/api/v1/files/capabilities").status_code == 401
    assert client.get("/api/v1/files/capabilities", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert client.get("/api/v1/files/capabilities", headers={"Authorization": f"Bearer {token}"}).status_code == 200
    challenge = "a" * 64
    expected = hmac.new(token.encode(), challenge.encode(), hashlib.sha256).hexdigest()
    assert client.get("/health", params={"challenge": challenge}).json()["proof"] == expected


def test_failed_batch_cleans_working_files(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "data_directory", tmp_path)
    response = TestClient(app).post("/api/v1/files/upload", files=[
        ("files", ("good.csv", b"item,qty\na,1\n")),
        ("files", ("bad.xlsx", b"PK\x03\x04broken")),
    ])
    assert response.status_code == 422
    assert list(get_settings().upload_directory.iterdir()) == []


def test_csv_delimiter_and_unicode(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "data_directory", tmp_path)
    client = TestClient(app)
    uploaded = client.post("/api/v1/files/upload", files=[
        ("files", ("caf\u00e9.csv", "item;qty\n\u20accaf\u00e9;0012\n".encode("cp1252"))),
    ])
    assert uploaded.status_code == 200
    item = uploaded.json()[0]
    assert item["name"] == "caf\u00e9.csv"
    result = client.post("/api/v1/files/inspect-header", json={"file_id": item["id"], "sheet_name": "CSV", "header_row": 1})
    assert result.json()["sample_rows"] == [{"item": "\u20accaf\u00e9", "qty": "0012"}]


def test_pdf_unicode_and_long_value(tmp_path):
    result = ValidationResult(
        id="synthetic", project_name="\u4e2d\u6587 \u20b1 \U0001f600",
        preset="custom_comparison_builder", created_at="2026-01-01T00:00:00Z",
        total_selected_rows=1,
        discrepancies=[RuleDiscrepancy(rule_id="r", rule_name="Rule", rule_type="compare_values", severity="high", expected_value="x" * 15_000)],
    )
    path = PdfReportGenerator().generate(result, tmp_path / "unicode report.pdf")
    content = path.read_bytes()
    assert content.startswith(b"%PDF")
    assert b"/FontFile2" in content
    assert content.count(b"/Type /Page") > 3


def test_file_id_validation_precedes_metadata(monkeypatch):
    def unexpected(*args):
        pytest.fail("invalid file identifier reached metadata lookup")
    monkeypatch.setattr(file_service, "_read_file_metadata", unexpected)
    with pytest.raises(Exception, match="This file could not be found"):
        file_service.get_file("../invalid")


def test_supplementary_pdf_codepoint_uses_utf16_surrogates():
    assert "<00> <D83DDE00>" in unicode_cmap("Synthetic", [0x1F600])


def test_only_old_unpacked_clario_folders_are_removed(tmp_path):
    import os
    import time

    from run_server import remove_leftover_unpacked_files

    def unpacked(name, *, clario=True, old=True):
        fonts = tmp_path / name / "app" / "reports" / "fonts"
        fonts.mkdir(parents=True)
        (fonts / ("NotoSansSC.ttf" if clario else "Other.ttf")).write_bytes(b"x")
        if old:
            os.utime(tmp_path / name, (time.time() - 7200,) * 2)
        return tmp_path / name

    leftover, current = unpacked("_MEI1"), unpacked("_MEI2")
    recent, foreign = unpacked("_MEI3", old=False), unpacked("_MEI4", clario=False)
    remove_leftover_unpacked_files(tmp_path, current)
    assert not leftover.exists()
    assert sorted(path.name for path in tmp_path.iterdir()) == [current.name, recent.name, foreign.name]
