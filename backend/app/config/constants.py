APP_DISPLAY_NAME = "Clario"
APP_PACKAGE_NAME = "clario"
APP_VERSION = "0.1.2"
API_PREFIX = "/api/v1"
SUPPORTED_FILE_EXTENSIONS = frozenset({".xlsx", ".xls", ".csv"})
MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024
MAX_FILES_PER_SESSION = 10
MAX_UPLOAD_REQUEST_BYTES = 105 * 1024 * 1024
MAX_WORKBOOK_EXPANDED_BYTES = 200 * 1024 * 1024
MAX_SHEETS = 50
MAX_SHEET_ROWS = 200_000
MAX_SHEET_COLUMNS = 500
MAX_SHEET_CELLS = 2_000_000
DEFAULT_IGNORED_TERMS = (
    "total", "subtotal", "grand total", "signature", "prepared by", "bidder",
    "page", "terms", "delivery", "payment",
)
