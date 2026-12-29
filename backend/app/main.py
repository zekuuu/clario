import asyncio
import hashlib
import hmac
import logging
import re
import sqlite3
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from collections.abc import AsyncIterator, Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.routes import files, reports, setup, validation
from app.config.constants import API_PREFIX, APP_DISPLAY_NAME, APP_VERSION, MAX_UPLOAD_REQUEST_BYTES
from app.config.settings import CLARIO_DATABASE_NAME, default_data_directory, get_settings
from app.core.exceptions import AppError
from app.core.logging import configure_logging
from app.database.migrations import migrate

# Only the desktop shell and the Vite dev server may call the API from a browser context.
ALLOWED_ORIGINS = (
    "http://127.0.0.1:1420",
    "http://localhost:1420",
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
)
# Rejects DNS-rebinding requests whose Host is an attacker domain resolving to 127.0.0.1.
# "testserver" is the host FastAPI's TestClient uses.
PACKAGED = getattr(sys, "frozen", False)
if PACKAGED:
    ALLOWED_ORIGINS = ALLOWED_ORIGINS[2:]
ALLOWED_HOSTS = ["127.0.0.1", "localhost"] if PACKAGED else ["127.0.0.1", "localhost", "testserver"]
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
# Heavy parsing runs in a worker thread so /health keeps answering; the desktop UI treats a slow
# health check as a dead service. Data requests still run one at a time, as saved files expect.
# ponytail: one global lock, per-session locks if parallel requests ever matter.
_api_lock = asyncio.Lock()


def ensure_writable_data_directory(directory: Path) -> None:
    """Fail fast with a clear message, e.g. an all-users install whose data folder lost its write grant."""
    try:
        directory.mkdir(parents=True, exist_ok=True)
        probe = directory / ".write-test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
    except OSError as error:
        logging.getLogger("clario").critical("Data folder %s is not writable: %s", directory, error)
        raise RuntimeError(f"Clario cannot write to its data folder: {directory}") from error


def mark_owned_data_directory(directory: Path) -> None:
    """The uninstaller only removes a folder with this marker, so never claim one holding unrelated files."""
    # run_server.py creates "logs" before the app starts; a database means Clario already owns the folder.
    names = {path.name for path in directory.iterdir()}
    if CLARIO_DATABASE_NAME in names or names <= {"logs"}:
        (directory / ".clario-data-folder").write_text("Clario private data.", encoding="utf-8")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.log_level)
    ensure_writable_data_directory(settings.data_directory)
    if PACKAGED and settings.data_directory.resolve() == default_data_directory().resolve():
        mark_owned_data_directory(settings.data_directory)
    migrate()
    yield


_settings = get_settings()
app = FastAPI(
    title=APP_DISPLAY_NAME,
    version=APP_VERSION,
    docs_url="/docs" if _settings.enable_docs and not PACKAGED else None,
    redoc_url=None,
    openapi_url="/openapi.json" if _settings.enable_docs and not PACKAGED else None,
    lifespan=lifespan,
)


@app.middleware("http")
async def reject_cross_site_writes(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    """Block CSRF: browsers always send Origin on cross-site writes, including CORS-simple ones."""
    origin = request.headers.get("origin")
    if request.method in UNSAFE_METHODS and origin is not None and origin not in ALLOWED_ORIGINS:
        return JSONResponse(status_code=403, content={"code": "FORBIDDEN_ORIGIN", "detail": "This request was blocked to protect your data."})
    token = get_settings().session_token
    if request.url.path.startswith(API_PREFIX + "/") and (PACKAGED or token):
        supplied = request.headers.get("authorization", "")
        if not token or not hmac.compare_digest(supplied.encode(), f"Bearer {token}".encode()):
            return JSONResponse(status_code=401, content={"code": "UNAUTHORIZED", "detail": "Clario could not confirm this request. Restart Clario and try again."})
    if request.url.path == API_PREFIX + "/files/upload" and request.method == "POST":
        length = request.headers.get("content-length")
        if length is None or not length.isdecimal():
            return JSONResponse(status_code=411, content={"code": "LENGTH_REQUIRED", "detail": "The files could not be added. Try again."})
        if int(length) > MAX_UPLOAD_REQUEST_BYTES:
            return JSONResponse(status_code=413, content={"code": "UPLOAD_TOO_LARGE", "detail": "These files are larger than 105 MB together. Add fewer files."})
    if request.url.path.startswith(API_PREFIX + "/"):
        async with _api_lock:
            return await call_next(request)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=list(ALLOWED_ORIGINS),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "Accept", "Cache-Control", "Pragma", "Authorization"],
    expose_headers=["Content-Disposition", "X-Report-Filename"],
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)


@app.exception_handler(AppError)
async def handle_app_error(request: Request, error: AppError) -> JSONResponse:
    return JSONResponse(
        status_code=error.status_code,
        content={"code": error.code, "detail": error.message, "path": request.url.path},
    )


@app.get("/health", tags=["system"])
async def health(challenge: str | None = None) -> dict[str, str]:
    result = {"status": "ok", "service": APP_DISPLAY_NAME, "version": APP_VERSION}
    token = get_settings().session_token
    if token and challenge and re.fullmatch(r"[0-9a-f]{64}", challenge):
        result["proof"] = hmac.new(token.encode(), challenge.encode(), hashlib.sha256).hexdigest()
    return result


@app.exception_handler(sqlite3.DatabaseError)
async def handle_database_error(request: Request, error: sqlite3.DatabaseError) -> JSONResponse:
    logging.getLogger("clario").error("Database operation failed: %s", type(error).__name__)
    return JSONResponse(status_code=503, content={"code": "DATABASE_UNAVAILABLE", "detail": "Clario could not open your saved sessions. Close Clario, open it again, and retry."})


app.include_router(files.router, prefix=API_PREFIX)
app.include_router(validation.router, prefix=API_PREFIX)
app.include_router(reports.router, prefix=API_PREFIX)
app.include_router(setup.router, prefix=API_PREFIX)
