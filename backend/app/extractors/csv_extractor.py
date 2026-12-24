import codecs
import csv
from pathlib import Path

import pandas as pd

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


def read_csv(path: Path, nrows: int | None = None) -> pd.DataFrame:
    encoding, delimiter = csv_format(path)
    try:
        return pd.read_csv(path, header=None, dtype=object, encoding=encoding, sep=delimiter, nrows=nrows, keep_default_na=False, na_values=[""])
    except UnicodeDecodeError:
        if encoding != "utf-8-sig":
            raise
        return pd.read_csv(path, header=None, dtype=object, encoding="cp1252", sep=delimiter, nrows=nrows, keep_default_na=False, na_values=[""])


class CsvExtractor(BaseExtractor[dict[str, pd.DataFrame]]):
    def supports(self, path: Path) -> bool:
        return path.suffix.lower() == ".csv"

    def extract(self, path: Path) -> dict[str, pd.DataFrame]:
        return {"CSV": read_csv(path)}
