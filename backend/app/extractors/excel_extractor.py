from pathlib import Path

import pandas as pd

from app.extractors.base_extractor import BaseExtractor


class ExcelExtractor(BaseExtractor[dict[str, pd.DataFrame]]):
    def supports(self, path: Path) -> bool:
        return path.suffix.lower() in {".xlsx", ".xls"}

    def extract(self, path: Path) -> dict[str, pd.DataFrame]:
        with pd.ExcelFile(path) as workbook:
            return {name: self.extract_sheet(path, name) for name in workbook.sheet_names}

    def extract_sheet(self, path: Path, sheet_name: str) -> pd.DataFrame:
        options = {"keep_links": False} if path.suffix.lower() == ".xlsx" else {}
        with pd.ExcelFile(path, engine_kwargs=options) as workbook:
            return pd.read_excel(workbook, sheet_name=sheet_name, header=None, dtype=object, keep_default_na=False, na_values=[""])
