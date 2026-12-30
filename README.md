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
<a href="https://github.com/zekuuu/clario/releases/tag/v1.1.1"><img src="https://img.shields.io/badge/release-v1.1.1-0F766E" alt="Clario v1.1.1 release"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-proprietary-555" alt="License: proprietary"></a>
</p>

</div>

---

# Table of Contents

- [Clario](#clario)
    - [The Modern Workspace for Spreadsheet Validation](#the-modern-workspace-for-spreadsheet-validation)
- [Why Clario](#why-clario)
  - [The Story Behind Clario](#the-story-behind-clario)
- [Download](#download)
- [What it does](#what-it-does)
- [Features](#features)
- [Screenshots](#screenshots)
  - [Application Overview](#application-overview)
  - [Comparison Builder](#comparison-builder)
  - [Validation Results](#validation-results)
- [Use Cases](#use-cases)
- [Limits](#limits)
- [Your data](#your-data)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Testing](#testing)
- [Contributing, Security and License](#contributing-security-and-license)

---

# Why Clario

Your approved list says 24. The supplier's quote says 42. Clario finds that row for you.

Clario is a Windows app that compares spreadsheets row by row and marks what is different. Everything runs on your PC.

## The Story Behind Clario

Clario started when I was helping my mother check procurement documents. The spreadsheets contained hundreds of entries typed in by hand, and each file had its own layout. Before we could check a single quantity or price, we had to figure out which columns matched.

At first, I used ChatGPT to compare the files and flag discrepancies. When the next set of documents came along, I found myself explaining the same checks all over again.

I wanted my mother to be able to run those checks herself, so I built a desktop app that could do the comparisons locally on her computer.

That first procurement tool grew into Clario. Today, you can use it to compare other kinds of spreadsheets, revisit a saved session and export a PDF report showing exactly where the values differ.

---

# Download

**[Download Clario v1.1.1 for Windows (x64)](https://github.com/zekuuu/clario/releases/download/v1.1.1/Clario_1.1.1_x64-setup.exe)**, or see [what changed](https://github.com/zekuuu/clario/releases/tag/v1.1.1) and [all versions](https://github.com/zekuuu/clario/releases).

Run the setup and choose **Only me** or **All Windows users**.

The installer is unsigned, so Windows SmartScreen may display a warning. To verify the download, run `Get-FileHash` on the installer and compare the result with the `.sha256` file on the release page.

Clario updates itself. It downloads new versions in the background, then restarts to install them. You can turn this off in **Settings & updates**. [More about updates](docs/updates.md)

# What it does

1. **Add your files.** Up to 10 at a time: `.xlsx`, `.xls` or `.csv`.
2. **Confirm the rows.** Clario finds the header row and the first row of data. You check that it is right.
3. **Choose what to compare.** Pick the columns, or use the suggested ones. The names do not have to match, so "Approved Qty" can be checked against "Offered Qty".
4. **Run it.** Clario pairs the rows by position or by item number, then lists every discrepancy with its file, sheet and row.
5. **Export a PDF** with the summary and every discrepancy.

Besides comparing values, rules can check a calculation (quantity × unit cost = total), find blanks in required columns, and find duplicates. Number and amount rules can allow a small difference, and text rules can ignore capital letters, spacing or punctuation.

Each comparison is saved as a session, so you can reopen it, change a rule and run it again.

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

<img src="./docs/screenshots/dashboard.png" width="900" alt="dashboard">
<img src="./docs/screenshots/row-setup.png" width="900" alt="row setup">

## Comparison Builder

<img src="./docs/screenshots/comparison-builder.png" width="900" alt="comparison builder">

## Validation Results

<img src="./docs/screenshots/validation-results.png" width="900" alt="validation results">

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

# Limits

- Windows only.
- 50 MB per file and 105 MB together. A sheet can have up to 200,000 rows, 500 columns and 2 million cells.
- Files with macros are not supported. Save them as `.xlsx` first.
- Formulas are read as their last saved result. Open and save the file in Excel if its values may be old.
- Numbers use commas for thousands and a period for decimals. A value that is not clearly a number stops the check and tells you which row to fix.

# Your data

Clario works on copies, so your original files are never changed. Sessions, copies and reports are kept in `%LOCALAPPDATA%\Clario\data`, private to your Windows account. Clario only goes online to look for new versions.

Coming from version 0.1.0? On the first start Clario offers to move or copy the sessions from its old `.clario` folder. If you installed 0.1.0 in a folder of your own, close Clario and copy that installation's data folder to `%LOCALAPPDATA%\Clario\data`, but only if that folder is empty. Keep a backup of the old one.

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

The React UI (Vite, inside the Tauri window) talks to a local FastAPI service at `http://127.0.0.1:8766/api/v1`. Sessions, uploaded working copies, generated PDFs and logs are stored under the current Windows account in `%LOCALAPPDATA%\Clario\data`. Running from source uses `backend/data/`. `CLARIO_DATA_DIRECTORY` is a developer override. The packaged service requires a per-launch credential and uses loopback connections only. Spreadsheet contents are processed locally.

See [architecture.md](docs/architecture.md) for more details.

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

See [development.md](docs/development.md) for release instructions and [dev-troubleshooting.md](docs/dev-troubleshooting.md) for setup issues.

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
