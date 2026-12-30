# Development

Requirements: Windows, Python 3.12–3.14, Node.js 20–24, and the Rust toolchain for Tauri.

```powershell
# Backend
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt

# Frontend
cd ..\frontend
npm ci

# Run backend + desktop shell together (from the repo root)
cd ..
.\run-dev.ps1
```

`run-dev.ps1` starts the backend on `127.0.0.1:8766`, waits for `/health`, then launches `tauri dev`, which serves the UI from Vite on port 1420. To work on the UI in a browser instead, run the backend and `npm run dev` in `frontend/`, then open `http://127.0.0.1:1420`.

To build the installer, run `.\build-desktop.ps1` from the repo root. It compiles the branded NSIS interface using the Visual Studio C++ build tools, packages the backend with PyInstaller into a sidecar (`desktop/tauri/binaries/`), then runs `tauri build` with `desktop/tauri/tauri.bundle.conf.json`, producing a single `Clario_<version>_x64-setup.exe`, copied to `releases/<version>/`.

GitHub builds a downloadable Windows setup on each push to `main`, and also supports manual workflow runs. To prepare a GitHub release, bump the application versions, commit, then push a matching tag (for example, `git tag v1.1.0` followed by `git push origin v1.1.0`). The Release workflow builds the setup, attaches it, its SHA-256 checksum, signed updater signature and latest.json manifest to a draft release (a pre-release for versions below 1.0.0 or with a suffix such as `-beta.1`), and retains the files as release assets. Tagged releases require the update signing secrets. Publish the draft from the GitHub Releases page. The packaged app starts the backend itself, shows the window immediately with a startup screen until `/health` answers, and stops the backend when it exits; the backend also exits on its own if the app process dies.

The branded setup wizard lets the user choose the installation scope, folder, Start menu shortcuts, desktop shortcut and whether to launch Clario. A dedicated uninstall.exe is available in the installation folder and in the Start menu when shortcuts are enabled. Existing installations offer an in-place update, repair or removal. In-place updates preserve the installation folder, scope, shortcuts and saved sessions. Both install scopes keep sessions private to each Windows account. Updates and ordinary uninstalls preserve the data. A per-user uninstall can explicitly remove a marked Clario data folder; machine-wide uninstalls preserve every user's sessions. Earlier custom/shared installations retain their old data folder. Back up the entire old data folder. For an earlier private custom installation, copy that data folder to `%LOCALAPPDATA%\Clario\data` while Clario is closed, only if the destination is empty. Data from shared installations should be transferred by its owner individually. WebView2 installation may require internet access if the runtime is missing.

Scripted installs: `Clario_<version>_x64-setup.exe /S /CurrentUser` (or `/AllUsers`) and `uninstall.exe /S [/DELETEAPPDATA]`. In silent mode the folder comes from the install scope; choosing a custom folder is done in the wizard.

See [docs/dev-troubleshooting.md](dev-troubleshooting.md) for common setup problems and [docs/updates.md](updates.md) for update preferences, signing and release verification.

## How it runs

The React UI (Vite, inside the Tauri window) talks to a local FastAPI service at `http://127.0.0.1:8766/api/v1`. Sessions, uploaded working copies, generated PDFs and logs are stored under the current Windows account in `%LOCALAPPDATA%\Clario\data`. Running from source uses `backend/data/`. `CLARIO_DATA_DIRECTORY` is a developer override. The packaged service requires a per-launch credential and uses loopback connections only. Spreadsheet contents are processed locally. Supported sheets are limited to 200,000 rows, 500 columns and 2 million cells. XLSX archives are limited to 200 MB expanded; uploads are limited to 50 MB per file and 105 MB combined. CSV supports comma, semicolon and tab delimiters, UTF-8 or Windows-1252. Numeric fields use commas for thousands, periods for decimals, and percentages as fractions. Ambiguous or invalid numbers are rejected. Recalculate formulas in Excel and save before comparison.

See [architecture.md](architecture.md) for how the code is organised.

## Testing

```powershell
cd backend; .venv\Scripts\python -m pytest
cd ..\frontend; npm run typecheck; npm run e2e
```

The e2e suite mocks the backend and starts Vite on port 1420 automatically. Run `npx playwright install chromium` once before the first run.
