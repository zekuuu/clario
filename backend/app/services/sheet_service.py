import csv
from functools import lru_cache
from pathlib import Path
from zipfile import ZipFile
from xml.etree.ElementTree import ParseError, iterparse
from typing import Any

import pandas as pd

from app.config.constants import MAX_SHEETS, MAX_SHEET_ROWS, MAX_SHEET_COLUMNS, MAX_SHEET_CELLS, MAX_WORKBOOK_EXPANDED_BYTES
from app.core.exceptions import AppError
from app.extractors.csv_extractor import CsvExtractor, csv_format, read_csv
from app.extractors.excel_extractor import ExcelExtractor
from app.models.file_models import SheetInfo
from app.normalizers.text_normalizer import normalize_text

HEADER_TERMS = ("item", "description", "particular", "specification", "qty", "quantity", "unit", "cost", "price", "amount", "total")
SHEET_PREVIEW_ROW_LIMIT = 60
EXCEL_MAX_ROWS = 1_048_576
FORMULA_WARNING = "Clario reads the last saved result of each formula. Open and save the file in Excel first if values may be old."


def _clean_header_value(value: object) -> str:
    if pd.isna(value):
        return ""
    text = normalize_text(value)
    return "" if text.casefold() == "nan" else text


def clean_headers(values: list[object]) -> list[str]:
    headers: list[str] = []
    used: set[str] = set()
    for index, value in enumerate(values):
        base = _clean_header_value(value) or f"Column {index + 1}"
        label = base
        count = 2
        while label.casefold() in used:
            label = f"{base} ({count})"
            count += 1
        used.add(label.casefold())
        headers.append(label)
    return headers


def _local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


@lru_cache(maxsize=128)
def _merged_ranges(path: Path, sheet_name: str) -> tuple[tuple[int, int, int, int], ...]:
    """Return zero-based, end-exclusive merged ranges."""
    if path.suffix.lower() == ".xls":
        import xlrd
        workbook = xlrd.open_workbook(path, formatting_info=True)
        return tuple(workbook.sheet_by_name(sheet_name).merged_cells)
    if path.suffix.lower() == ".xlsx":
        import openpyxl
        from openpyxl.utils.cell import range_boundaries
        workbook = openpyxl.load_workbook(path, read_only=True, data_only=True, keep_links=False)
        try:
            # Read the ranges directly: a full openpyxl load creates one object per merged cell,
            # so a tiny file declaring one huge merge could hang the service.
            part = workbook[sheet_name]._worksheet_path
        finally:
            workbook.close()
        ranges: list[tuple[int, int, int, int]] = []
        with ZipFile(path) as archive, archive.open(part) as stream:
            for _, element in iterparse(stream, events=("end",)):
                if _local_name(element.tag) == "mergeCell":
                    min_col, min_row, max_col, max_row = range_boundaries(element.attrib["ref"])
                    ranges.append((min_row - 1, max_row, min_col - 1, max_col))
                element.clear()
        return tuple(ranges)
    return ()


def _pad_values(values: list[Any], column_count: int) -> list[Any]:
    if len(values) >= column_count:
        return values[:column_count]
    return values + [None] * (column_count - len(values))


def composite_headers(path: Path, sheet_name: str, frame: pd.DataFrame, header_row: int) -> list[str]:
    """Combine split headings ending at the user-selected header row."""
    end_index = header_row - 1
    if end_index < 0 or end_index >= len(frame):
        raise ValueError("The header row is not in this sheet.")
    ranges = _merged_ranges(path, sheet_name)
    starts = [row_start for row_start, row_end, _, _ in ranges if row_start <= end_index < row_end]
    start_index = min(starts) if starts else end_index
    # Limit accidental inclusion of document titles while allowing common 2-5 row headers.
    start_index = max(start_index, end_index - 5)
    matrix = frame.iloc[start_index:end_index + 1].copy()
    for row_start, row_end, col_start, col_end in ranges:
        if row_end <= start_index or row_start > end_index or col_start >= len(frame.columns):
            continue
        anchor = frame.iat[row_start, col_start]
        for row in range(max(row_start, start_index), min(row_end, end_index + 1)):
            for column in range(col_start, min(col_end, len(frame.columns))):
                matrix.iat[row - start_index, column] = anchor
    combined: list[str] = []
    for column in range(len(frame.columns)):
        parts: list[str] = []
        for value in matrix.iloc[:, column].tolist():
            text = _clean_header_value(value)
            if text and text.casefold() not in {part.casefold() for part in parts}:
                parts.append(text)
        combined.append(" / ".join(parts))
    return clean_headers(combined)


def detect_header_index(frame: pd.DataFrame) -> int:
    if frame.empty:
        return 0
    best_index, best_score = 0, -1
    for index in range(min(len(frame), SHEET_PREVIEW_ROW_LIMIT)):
        values = [normalize_text(value, True) for value in frame.iloc[index].tolist() if not pd.isna(value)]
        non_empty = len(values)
        keyword_hits = sum(any(term in value for term in HEADER_TERMS) for value in values)
        distinct_hits = len({term for term in HEADER_TERMS if any(term in value for value in values)})
        score = keyword_hits * 4 + distinct_hits * 2 + min(non_empty, 8)
        if non_empty >= 2 and score > best_score:
            best_index, best_score = index, score
    return best_index


def inspect_header(path: Path, sheet_name: str, header_row: int) -> tuple[list[str], list[dict[str, object]]]:
    if path.suffix.lower() == ".csv":
        if sheet_name != "CSV":
            raise ValueError("Sheet not found")
        frame = read_csv(path)
    else:
        frame = ExcelExtractor().extract_sheet(path, sheet_name)
    index = header_row - 1
    if index < 0 or index >= len(frame):
        raise ValueError("The header row is not in this sheet.")
    headers = composite_headers(path, sheet_name, frame, header_row)
    samples = [{headers[i]: (None if pd.isna(value) else str(value)) for i, value in enumerate(row.tolist())} for _, row in frame.iloc[index + 1:index + 6].iterrows()]
    return headers, samples


def _frame_from_preview_rows(rows: list[list[Any]] | list[tuple[Any, ...]], column_count: int) -> pd.DataFrame:
    if not rows:
        return pd.DataFrame(columns=range(max(column_count, 0)))
    frame = pd.DataFrame([_pad_values(list(row), column_count) for row in rows])
    if column_count and len(frame.columns) < column_count:
        frame = frame.reindex(columns=range(column_count))
    return frame


def _make_basic_sheet_info(name: str, row_count: int, column_count: int, rows: list[list[Any]] | list[tuple[Any, ...]]) -> SheetInfo:
    frame = _frame_from_preview_rows(rows, column_count)
    has_real_values = not frame.empty and any(any(not pd.isna(value) and normalize_text(value) for value in row) for row in frame.values.tolist())
    detected_header_row = detect_header_index(frame) + 1 if has_real_values else 1
    return SheetInfo(
        name=name,
        row_count=max(row_count, 0),
        column_count=max(column_count, 0),
        detected_header_row=detected_header_row,
        headers=[],
        sample_rows=[],
    )


def ensure_sheet_size(rows: int, columns: int) -> None:
    if rows > MAX_SHEET_ROWS or columns > MAX_SHEET_COLUMNS or rows * columns > MAX_SHEET_CELLS:
        raise AppError("This sheet is too large for Clario. Split it into smaller files.", "SHEET_TOO_LARGE", 413)


def ensure_xlsx_archive(path: Path) -> None:
    with ZipFile(path) as archive:
        members = archive.infolist()
        if len(members) > 10_000 or sum(member.file_size for member in members) > MAX_WORKBOOK_EXPANDED_BYTES:
            raise AppError("This file is too large for Clario. Split it into smaller files.", "WORKBOOK_TOO_LARGE", 413)
        if any("vbaproject" in member.filename.casefold() for member in members):
            raise AppError("Files with macros are not supported. Save the file as .xlsx and add it again.", "UNSUPPORTED_FILE", 415)
        # Dimension declarations are editable. Check actual cells and coordinates
        # before openpyxl/pandas allocate a worksheet-shaped structure.
        from openpyxl.utils.cell import coordinate_to_tuple
        for member in members:
            with archive.open(member) as stream:
                events = iterparse(stream, events=("start", "end"))
                try:
                    _, root = next(events)
                except (ParseError, StopIteration):
                    continue  # images and other non-XML parts
                # Worksheets are recognised by content: a workbook may store them under any path.
                if _local_name(root.tag) != "worksheet":
                    continue
                count = row = col = max_row = max_col = 0
                for event, element in events:
                    if event == "end":
                        element.clear()
                        continue
                    name = _local_name(element.tag)
                    if name == "row":
                        # Cells may omit their own reference and inherit the row's position.
                        row, col = int(float(element.attrib.get("r", row + 1))), 0
                        if row > EXCEL_MAX_ROWS:
                            raise AppError("This sheet has too many rows for Clario. Split it into smaller files.", "SHEET_TOO_LARGE", 413)
                    elif name == "c":
                        ref = element.attrib.get("r")
                        cell_row, col = coordinate_to_tuple(ref) if ref else (row, col + 1)
                        count += 1
                        max_row, max_col = max(max_row, cell_row), max(max_col, col)
                        ensure_sheet_size(max_row, max_col)
                        if count > MAX_SHEET_CELLS:
                            raise AppError("This sheet is too large for Clario. Split it into smaller files.", "SHEET_TOO_LARGE", 413)


def _inspect_xlsx_sheets(path: Path) -> list[SheetInfo]:
    ensure_xlsx_archive(path)
    import openpyxl
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=True, keep_links=False)
    try:
        result: list[SheetInfo] = []
        if len(workbook.worksheets) > MAX_SHEETS:
            raise AppError("This file has too many sheets. Remove the ones you do not need.", "WORKBOOK_TOO_LARGE", 413)
        for worksheet in workbook.worksheets:
            # Files written without a <dimension> tag report max_row/max_column as None in
            # read-only mode, so recompute instead of trusting the stored size.
            if worksheet.max_row is None or worksheet.max_column is None:
                worksheet.reset_dimensions()
                worksheet.calculate_dimension(force=True)
            row_count = worksheet.max_row or 0
            column_count = worksheet.max_column or 0
            ensure_sheet_size(row_count, column_count)
            rows = list(
                worksheet.iter_rows(
                    min_row=1,
                    max_row=min(row_count, SHEET_PREVIEW_ROW_LIMIT),
                    max_col=column_count,
                    values_only=True,
                )
            ) if row_count and column_count else []
            info = _make_basic_sheet_info(worksheet.title, row_count, column_count, rows)
            info.hidden = worksheet.sheet_state != "visible"
            info.warnings = [FORMULA_WARNING]
            result.append(info)
        return result
    finally:
        workbook.close()


def _inspect_xls_sheets(path: Path) -> list[SheetInfo]:
    import xlrd
    workbook = xlrd.open_workbook(path, on_demand=True)
    try:
        result: list[SheetInfo] = []
        if len(workbook.sheet_names()) > MAX_SHEETS:
            raise AppError("This file has too many sheets. Remove the ones you do not need.", "WORKBOOK_TOO_LARGE", 413)
        for name in workbook.sheet_names():
            worksheet = workbook.sheet_by_name(name)
            ensure_sheet_size(worksheet.nrows, worksheet.ncols)
            rows = [worksheet.row_values(row_index, 0, worksheet.ncols) for row_index in range(min(worksheet.nrows, SHEET_PREVIEW_ROW_LIMIT))]
            info = _make_basic_sheet_info(name, worksheet.nrows, worksheet.ncols, rows)
            info.hidden = worksheet.visibility != 0
            info.warnings = [FORMULA_WARNING]
            result.append(info)
        return result
    finally:
        workbook.release_resources()


def _inspect_csv_sheet(path: Path) -> list[SheetInfo]:
    frame = read_csv(path, SHEET_PREVIEW_ROW_LIMIT)
    encoding, delimiter = csv_format(path)
    with path.open("r", encoding=encoding, errors="replace", newline="") as handle:
        row_count = 0
        for row in csv.reader(handle, delimiter=delimiter):
            if not row:
                continue
            row_count += 1
            ensure_sheet_size(row_count, max(len(row), len(frame.columns)))
    ensure_sheet_size(row_count, len(frame.columns))
    return [_make_basic_sheet_info("CSV", row_count, len(frame.columns), frame.values.tolist())]


def inspect_sheets(path: Path) -> list[SheetInfo]:
    """Return fast sheet metadata for upload.

    Upload should feel quick, so this intentionally avoids full pandas extraction,
    merged-header expansion, and per-sheet samples. Deep header/sample inspection
    still happens later for the chosen sheet through inspect_header/preview.
    """
    suffix = path.suffix.lower()
    if suffix == ".csv":
        return _inspect_csv_sheet(path)
    if suffix == ".xlsx":
        return _inspect_xlsx_sheets(path)
    if suffix == ".xls":
        return _inspect_xls_sheets(path)
    return []
