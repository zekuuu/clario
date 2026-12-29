<div align="center">

<img src="./frontend/public/assets/clario-logo_dark.png" width="120" alt="Clario Logo">

# Clario

### The Modern Workspace for Spreadsheet Validation

**Validate Smarter. Compare Faster. Trust Every Decision.**

<p>
A desktop application for comparing, validating, and auditing spreadsheet data through configurable workflows and automated reporting.
</p>

<br>

<p align="center">
<a href="https://www.microsoft.com/en-us/windows"><img src="https://img.shields.io/badge/Platform-Windows-blue?style=for-the-badge" alt="Platform: Windows"></a>
<a href="https://tauri.app/"><img src="https://img.shields.io/badge/Desktop-Tauri-24C8D8?style=for-the-badge&logo=tauri&logoColor=white" alt="Desktop: Tauri"></a>
<a href="https://react.dev/"><img src="https://img.shields.io/badge/Frontend-React-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="Frontend: React"></a>
<a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/Language-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="Language: TypeScript"></a>
<a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="Backend: FastAPI"></a>
<a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/Database-SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="Database: SQLite"></a>
</p>

<p align="center">
<a href="https://github.com/zekuuu/clario/actions/workflows/ci.yml"><img src="https://github.com/zekuuu/clario/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
<a href="https://github.com/zekuuu/clario/releases/tag/v1.0.1"><img src="https://img.shields.io/badge/release-v1.0.1-0F766E" alt="Clario v1.0.1 release"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-proprietary-555" alt="License: proprietary"></a>
</p>

</div>

---

# Table of Contents

- [Clario](#clario)
    - [The Modern Workspace for Spreadsheet Validation](#the-modern-workspace-for-spreadsheet-validation)
- [Table of Contents](#table-of-contents)
- [Why Clario](#why-clario)
- [Download](#download)
- [Features](#features)
- [Screenshots](#screenshots)
  - [Application Overview](#application-overview)
  - [Comparison Builder](#comparison-builder)
  - [Validation Results](#validation-results)
- [Use Cases](#use-cases)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Testing](#testing)
- [Contributing, Security and License](#contributing-security-and-license)

---

# Why Clario

Manual spreadsheet validation is repetitive, time-consuming, and prone to human error.

Clario provides a structured workspace for comparing, validating, and auditing spreadsheet data through configurable validation rules, persistent sessions, and automated reports.

Built for workflows where accuracy matters, Clario helps teams identify inconsistencies faster and maintain reliable data validation processes.

---

# Download

**[Download Clario v1.0.1 for Windows (x64)](https://github.com/zekuuu/clario/releases/download/v1.0.1/Clario_1.0.1_x64-setup.exe)**

See the [v1.0.1 release notes](https://github.com/zekuuu/clario/releases/tag/v1.0.1) or [all releases](https://github.com/zekuuu/clario/releases). Run the setup and choose **Only me** or **All Windows users**. Windows may request elevation for the installation.

The setup is not code-signed yet, so Windows SmartScreen may show "Windows protected your PC". Click **More info**, then **Run anyway**. Each release includes a `.sha256` file so you can verify the download with `Get-FileHash`. Clario keeps spreadsheet data local. Clario looks for new versions on GitHub when it opens and every 6 hours while it is open, and downloads them in the background. When an update is ready, Clario installs it and restarts by itself on the home screen, or waits for **Restart now** if you are in the middle of something. You can turn automatic updates off, or choose early versions, in **Settings & updates**. See [docs/updates.md](docs/updates.md).

---

# Features

<table>

<tr>

<td width="50%" valign="top">

<h3>
<img src="https://cdn.simpleicons.org/googlesheets/34A853" width="22">
Spreadsheet Validation
</h3>

Compare and validate spreadsheet files with support for:

- Item descriptions
- Quantities
- Units
- Pricing data
- Missing records
- Data inconsistencies

</td>

<td width="50%" valign="top">

<h3>
<img src="https://cdn.simpleicons.org/figma/F24E1E" width="22">
Comparison Builder
</h3>

Create configurable validation workflows using:

- Field mapping
- Comparison rules
- Custom validation logic

</td>

</tr>

<tr>

<td width="50%" valign="top">

<h3>
<img src="https://cdn.simpleicons.org/googledocs/4285F4" width="22">
Automated Reports
</h3>

Generate professional validation reports containing:

- Comparison summaries
- Detected discrepancies
- Audit information
- Exportable PDF report

</td>

<td width="50%" valign="top">

<h3>
<img src="https://cdn.simpleicons.org/github/FFFFFF" width="22">
Persistent Sessions
</h3>

Continue previous validation projects with:

- Saved configurations
- Previous comparisons
- Historical records

</td>

</tr>

<tr>

<td width="50%" valign="top">

<h3>
<img src="https://cdn.simpleicons.org/tailwindcss/06B6D4" width="22">
Modern Interface
</h3>

Designed with:

- Clean workspace layout
- Light and dark themes
- User-focused experience

</td>

<td width="50%" valign="top">

<h3>
<img src="https://cdn.simpleicons.org/tauri/24C8D8" width="22">
Desktop Application
</h3>

A native desktop experience powered by Tauri. The FastAPI backend runs locally on 127.0.0.1 only.

</td>

</tr>

</table>

---

# Screenshots

## Application Overview

<img src="./docs/screenshots/dashboard.png" width="900">
<img src="./docs/screenshots/row-setup.png" width="900">

## Comparison Builder

<img src="./docs/screenshots/comparison-builder.png" width="900">

## Validation Results

<img src="./docs/screenshots/validation-results.png" width="900">

---

# Use Cases

<table>

<tr>
<th>Area</th>
<th>Description</th>
</tr>

<tr>

<td>
Procurement
</td>

<td>
Validate supplier quotations, bidding documents, and purchase records.
</td>

</tr>

<tr>

<td>
Finance
</td>

<td>
Compare financial spreadsheets and identify inconsistencies.
</td>

</tr>

<tr>

<td>
Inventory
</td>

<td>
Audit product lists, quantities, and stock information.
</td>

</tr>

<tr>

<td>
Operations
</td>

<td>
Standardize spreadsheet validation workflows across teams.
</td>

</tr>

</table>

---

# Technology Stack

<details open>

<summary><strong>Frontend</strong></summary>

<br>

<table>

<tr>

<td align="center">

<a href="https://react.dev/">
<img src="https://cdn.simpleicons.org/react/61DAFB" width="45" alt="React">
</a>

<br>

React

</td>

<td align="center">

<a href="https://www.typescriptlang.org/">
<img src="https://cdn.simpleicons.org/typescript/3178C6" width="45" alt="TypeScript">
</a>

<br>

TypeScript

</td>

<td align="center">

<a href="https://vite.dev/">
<img src="https://cdn.simpleicons.org/vite/646CFF" width="45" alt="Vite">
</a>

<br>

Vite

</td>

<td align="center">

<a href="https://tailwindcss.com/">
<img src="https://cdn.simpleicons.org/tailwindcss/06B6D4" width="45" alt="Tailwind CSS">
</a>

<br>

Tailwind CSS

</td>

</tr>

</table>

</details>

<details open>

<summary><strong>Backend</strong></summary>

<br>

<table>

<tr>

<td align="center">

<a href="https://fastapi.tiangolo.com/">
<img src="https://cdn.simpleicons.org/fastapi/009688" width="45" alt="FastAPI">
</a>

<br>

FastAPI

</td>

<td align="center">

<a href="https://www.sqlite.org/">
<img src="https://cdn.simpleicons.org/sqlite/003B57" width="45" alt="SQLite">
</a>

<br>

SQLite

</td>

</tr>

</table>

</details>

<details open>

<summary><strong>Desktop Runtime</strong></summary>

<br>

<a href="https://tauri.app/">
<img src="https://cdn.simpleicons.org/tauri/24C8D8" width="45" alt="Tauri">
</a>

<br>

Tauri

</details>

---

# Architecture

```text
Spreadsheet Files

        │

        ▼

File Processing Layer

        │

        ▼

Comparison Configuration

        │

        ▼

Validation Engine

        │

        ▼

Results Processing

        │

        ▼

Report Generation
```

The React UI (Vite, inside the Tauri window) talks to a local FastAPI service at `http://127.0.0.1:8766/api/v1`. Sessions, uploaded working copies, generated PDFs and logs are stored under the current Windows account in `%LOCALAPPDATA%\Clario\data`. Running from source uses `backend/data/`. `CLARIO_DATA_DIRECTORY` is a developer override. The packaged service requires a per-launch credential and uses loopback connections only. Spreadsheet contents are processed locally. Supported sheets are limited to 200,000 rows, 500 columns and 2 million cells. XLSX archives are limited to 200 MB expanded; uploads are limited to 50 MB per file and 105 MB combined. CSV supports comma, semicolon and tab delimiters, UTF-8 or Windows-1252. Numeric fields use commas for thousands, periods for decimals, and percentages as fractions. Ambiguous or invalid numbers are rejected. Recalculate formulas in Excel and save before comparison.

Versions before the installer kept their data in `~/.clario`. On first start the app offers to move or copy that data into the new folder, or to start fresh; the original is only removed if you choose **Move here**.

---

# Getting Started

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

GitHub builds a downloadable Windows setup on each push to `main`, and also supports manual workflow runs. To prepare a GitHub release, bump the application versions, commit, then push a matching tag (for example, `git tag v1.0.1` followed by `git push origin v1.0.1`). The Release workflow builds the setup, attaches it, its SHA-256 checksum, signed updater signature and latest.json manifest to a draft release (a pre-release for versions below 1.0.0 or with a suffix such as `-beta.1`), and retains the files as release assets. Tagged releases require the update signing secrets. Publish the draft from the GitHub Releases page. The packaged app starts the backend itself, shows the window immediately with a startup screen until `/health` answers, and stops the backend when it exits; the backend also exits on its own if the app process dies.

The branded setup wizard lets the user choose the installation scope, folder, Start menu shortcuts, desktop shortcut and whether to launch Clario. A dedicated uninstall.exe is available in the installation folder and in the Start menu when shortcuts are enabled. Existing installations offer an in-place update, repair or removal. In-place updates preserve the installation folder, scope, shortcuts and saved sessions. Both install scopes keep sessions private to each Windows account. Updates and ordinary uninstalls preserve the data. A per-user uninstall can explicitly remove a marked Clario data folder; machine-wide uninstalls preserve every user's sessions. Earlier custom/shared installations retain their old data folder. Back up the entire old data folder. For an earlier private custom installation, copy that data folder to `%LOCALAPPDATA%\Clario\data` while Clario is closed, only if the destination is empty. Data from shared installations should be transferred by its owner individually. WebView2 installation may require internet access if the runtime is missing.

Scripted installs: `Clario_<version>_x64-setup.exe /S /CurrentUser` (or `/AllUsers`) and `uninstall.exe /S [/DELETEAPPDATA]`. In silent mode the folder comes from the install scope; choosing a custom folder is done in the wizard.

See [docs/dev-troubleshooting.md](docs/dev-troubleshooting.md) for common setup problems and [docs/updates.md](docs/updates.md) for update preferences, signing and release verification.

---

# Testing

```powershell
cd backend; .venv\Scripts\python -m pytest
cd ..\frontend; npm run typecheck; npm run e2e
```

The e2e suite mocks the backend and starts Vite on port 1420 automatically. Run `npx playwright install chromium` once before the first run.

---

# Contributing, Security and License

- Bug reports and suggestions: [open an issue](https://github.com/zekuuu/clario/issues/new/choose). See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a pull request.
- Security problems: report them privately as described in [SECURITY.md](SECURITY.md).
- Release history: [CHANGELOG.md](CHANGELOG.md).
- Clario is proprietary: you may use the official installer, but the source code may not be copied or reused. See [LICENSE](LICENSE). The installer includes [third-party notices](THIRD_PARTY_NOTICES.txt) and font license files.
