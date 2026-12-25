"""Generate distribution notices from the resolved, installed dependency sets."""
import importlib.metadata as metadata
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sections = [
    "CLARIO THIRD-PARTY NOTICES\n",
    "Dependency inventories include selected build/transitive packages. License texts and upstream sources follow.\n",
]


def add_package(name, version, license_name, source, files):
    sections.append(f"\n{'=' * 72}\n{name} {version}\nLicense: {license_name or 'See upstream license'}\nSource: {source}\n")
    for path in sorted(set(files)):
        if path.is_file():
            sections.append(f"\n--- {path.name} ---\n{path.read_text(encoding='utf-8', errors='replace')}\n")


def is_notice(path):
    return path.name.lower().startswith(("license", "copying", "notice", "copyright", "ofl"))


lock = json.loads((ROOT / "frontend/package-lock.json").read_text(encoding="utf-8"))
for name, package in lock["packages"].items():
    if not name or package.get("dev"):
        continue
    directory = ROOT / "frontend" / name
    add_package(name.removeprefix("node_modules/"), package["version"], package.get("license"), package.get("resolved", "https://www.npmjs.com/"), [p for p in directory.iterdir() if is_notice(p)])

for line in (ROOT / "backend/constraints.txt").read_text(encoding="utf-8").splitlines():
    if "==" not in line or line.startswith("#"):
        continue
    name, version = line.split("==", 1)
    try:
        distribution = metadata.distribution(name)
    except metadata.PackageNotFoundError:
        continue
    m = distribution.metadata
    files = [Path(distribution.locate_file(file)) for file in distribution.files or [] if is_notice(Path(file))]
    license_name = m.get("License-Expression") or m.get("License") or ", ".join(m.get_all("Classifier") or [])
    add_package(name, distribution.version, license_name, f"https://pypi.org/project/{name}/{version}/", files)

# PyInstaller embeds the interpreter that runs this script.
python_license = Path(sys.base_prefix) / "LICENSE.txt"
if not python_license.is_file():
    raise SystemExit(f"Python license not found: {python_license}")
add_package("Python", sys.version.split()[0], "PSF-2.0", "https://www.python.org/", [python_license])

cargo = subprocess.run(
    ["cargo", "metadata", "--locked", "--filter-platform", "x86_64-pc-windows-msvc", "--format-version", "1", "--manifest-path", str(ROOT / "desktop/tauri/Cargo.toml")],
    check=True, capture_output=True, text=True, encoding="utf-8",
)
for package in sorted(json.loads(cargo.stdout)["packages"], key=lambda item: item["name"]):
    if package["name"] == "clario":
        continue
    directory = Path(package["manifest_path"]).parent
    files = [p for p in directory.iterdir() if is_notice(p)]
    if package.get("license_file"):
        files.append(directory / package["license_file"])
    add_package(package["name"], package["version"], package.get("license"), f"https://crates.io/crates/{package['name']}/{package['version']}", files)

for path in sorted((ROOT / "backend/app/reports/fonts").glob("*-OFL.txt")):
    add_package(path.stem, "Google Fonts static instance", "OFL-1.1", "https://github.com/google/fonts/tree/main/ofl", [path])

(ROOT / "THIRD_PARTY_NOTICES.txt").write_text("\n".join(sections), encoding="utf-8", newline="\n")
