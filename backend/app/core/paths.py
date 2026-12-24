from pathlib import Path
from uuid import uuid4


def ensure_private_directory(path: Path) -> Path:
    """Create an application-owned local directory when persistence is enabled."""
    path.mkdir(parents=True, exist_ok=True)
    return path



def atomic_write_text(path: Path, content: str) -> None:
    temporary = path.with_name(f".{path.name}.{uuid4().hex}.tmp")
    try:
        with temporary.open("w", encoding="utf-8") as stream:
            stream.write(content)
            stream.flush()
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)
