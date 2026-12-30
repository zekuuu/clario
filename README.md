<img src="./frontend/public/assets/clario-logo_dark.png" width="96" alt="">

# Clario

Your approved list says 24. The supplier's quote says 42. Clario finds that row for you.

Clario is a Windows app that compares spreadsheets row by row and marks what is different. Everything runs on your PC.

<a href="https://github.com/zekuuu/clario/actions/workflows/ci.yml"><img src="https://github.com/zekuuu/clario/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>

<img src="./docs/screenshots/validation-results.png" width="900" alt="Results page. The words that differ between the expected and actual value are marked in yellow.">

## Download

**[Download Clario v1.1.0 for Windows (x64)](https://github.com/zekuuu/clario/releases/download/v1.1.0/Clario_1.1.0_x64-setup.exe)**, or see [what changed](https://github.com/zekuuu/clario/releases/tag/v1.1.0) and [all versions](https://github.com/zekuuu/clario/releases).

Run the setup and choose **Only me** or **All Windows users**.

Windows may show "Windows protected your PC", because the setup is not code-signed yet. Click **More info**, then **Run anyway**. To check your download first, compare it with the `.sha256` file on the release page using `Get-FileHash`.

Clario updates itself. It downloads new versions in the background, then restarts to install them. You can turn this off in **Settings & updates**. [More about updates](docs/updates.md)

## What it does

1. **Add your files.** Up to 10 at a time: `.xlsx`, `.xls` or `.csv`.
2. **Confirm the rows.** Clario finds the header row and the first row of data. You check that it is right.
3. **Choose what to compare.** Pick the columns, or use the suggested ones. The names do not have to match, so "Approved Qty" can be checked against "Offered Qty".
4. **Run it.** Clario pairs the rows by position or by item number, then lists every discrepancy with its file, sheet and row.
5. **Export a PDF** with the summary and every discrepancy.

Besides comparing values, rules can check a calculation (quantity × unit cost = total), find blanks in required columns, and find duplicates. Number and amount rules can allow a small difference, and text rules can ignore capital letters, spacing or punctuation.

Each comparison is saved as a session, so you can reopen it, change a rule and run it again.

<img src="./docs/screenshots/comparison-builder.png" width="900" alt="Comparison builder with two spreadsheets set up as sources.">

## Limits

- Windows only.
- 50 MB per file and 105 MB together. A sheet can have up to 200,000 rows, 500 columns and 2 million cells.
- Files with macros are not supported. Save them as `.xlsx` first.
- Formulas are read as their last saved result. Open and save the file in Excel if its values may be old.
- Numbers use commas for thousands and a period for decimals. A value that is not clearly a number stops the check and tells you which row to fix.

## Your data

Clario works on copies, so your original files are never changed. Sessions, copies and reports are kept in `%LOCALAPPDATA%\Clario\data`, private to your Windows account. Clario only goes online to look for new versions.

## Getting started

Coming from version 0.1.0? On the first start Clario offers to move or copy the sessions from its old `.clario` folder. If you installed 0.1.0 in a folder of your own, close Clario and copy that installation's data folder to `%LOCALAPPDATA%\Clario\data`, but only if that folder is empty. Keep a backup of the old one.

To run Clario from source, build the setup or publish a release, see [docs/development.md](docs/development.md). It is built with React, TypeScript, Tauri, FastAPI and SQLite.

## Help and license

- Something wrong or missing? [Open an issue](https://github.com/zekuuu/clario/issues/new/choose).
- Security problems: report them privately, as described in [SECURITY.md](SECURITY.md).
- Changes in each version: [CHANGELOG.md](CHANGELOG.md). Want to contribute? Start with [CONTRIBUTING.md](CONTRIBUTING.md).
- Clario is free to use but proprietary: the source code may not be copied or reused. See [LICENSE](LICENSE). The setup includes [third-party notices](THIRD_PARTY_NOTICES.txt) and font licenses.
