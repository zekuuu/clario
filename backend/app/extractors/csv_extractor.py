import codecs
import csv
from pathlib import Path

import pandas as pd

from app.config.constants import MAX_SHEET_COLUMNS
from app.core.exceptions import AppError
from app.extractors.base_extractor import BaseExtractor


def csv_format(path: Path) -> tuple[str, str]:
    with path.open("rb") as stream:
        sample = stream.read(64 * 1024)
    try:
        text = codecs.getincrementaldecoder("utf-8-sig")().decode(sample, final=False)
        encoding = "utf-8-sig"
    except UnicodeDecodeError:
        text = sample.decode("cp1252", errors="replace")
        encoding = "cp1252"
    try:
        delimiter = csv.Sniffer().sniff(text, delimiters=",;\t").delimiter
    except csv.Error:
        # Single-column files are valid.
        delimiter = ","
    return encoding, delimiter


def _widest_row(path: Path, encoding: str, delimiter: str) -> int:
    with path.open("r", encoding=encoding, newline="") as handle:
        width = max((len(row) for row in csv.reader(handle, delimiter=delimiter)), default=0)
    if width > MAX_SHEET_COLUMNS:
        raise AppError("This sheet is too large for Clario. Split it into smaller files.", "SHEET_TOO_LARGE", 413)
    return width


def _read(path: Path, encoding: str, delimiter: str, nrows: int | None) -> pd.DataFrame:
    def load(names: range | None = None) -> pd.DataFrame:
        return pd.read_csv(path, header=None, names=names, dtype=object, encoding=encoding, sep=delimiter, nrows=nrows, keep_default_na=False, na_values=[""])

    try:
        return load()
    except pd.errors.ParserError:
        # pandas sizes the table from the first line, so a short title above the headers fails.
        return load(range(_widest_row(path, encoding, delimiter)))


def read_csv(path: Path, nrows: int | None = None) -> pd.DataFrame:
    encoding, delimiter = csv_format(path)
    try:
        return _read(path, encoding, delimiter, nrows)
    except UnicodeDecodeError:
        if encoding != "utf-8-sig":
            raise
        return _read(path, "cp1252", delimiter, nrows)


class CsvExtractor(BaseExtractor[dict[str, pd.DataFrame]]):
    def supports(self, path: Path) -> bool:
        return path.suffix.lower() == ".csv"

    def extract(self, path: Path) -> dict[str, pd.DataFrame]:
        return {"CSV": read_csv(path)}
