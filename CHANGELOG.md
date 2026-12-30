# Changelog

All notable changes to Clario are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/).

## [1.1.1] - 2026-12-30

### Fixed

- Reopening a saved session no longer says that its files have no row preview. Clario loads the rows by itself.
- Opening Row setup in a reopened session keeps the rows you chose. It used to select the detected rows again without telling you.

## [1.1.0] - 2026-12-29

### Added

- The results page marks the exact words or numbers that differ in yellow.

### Changed

- The explanation of each discrepancy is always visible. It used to be cut off at the normal window size.
- Fields and rules are compact lists, so more of them fit on the screen. Labels only show what is unusual, such as "Required" or "Off".
- The export page starts with one sentence about the result instead of repeating its numbers.
- A calmer look: fewer boxes, two corner sizes, and shadows only on things that float.
- The README is shorter and starts with what Clario does. Developer instructions moved to `docs/development.md`.

## [1.0.1] - 2026-12-29

### Changed

- "Discrepancies" is back as the word for differences Clario finds, in the app and in PDF reports.

### Fixed

- If an update fails partway, Clario goes back to the version you had and opens it again.
- Closing Clario no longer leaves about 45 MB of temporary files behind each time. Files left by earlier versions are removed.
- Clario starts its own service again if it stopped during startup.

## [1.0.0] - 2026-12-29

First stable release.

### Added

- Clario updates itself. It looks for new versions when it opens and every 6 hours while it is open, and downloads them in the background.
- When an update is ready, Clario installs it and restarts by itself on the home screen. If you are in the middle of something, it waits until you click **Restart now**. Setup only shows a progress bar, with nothing to click.
- You can turn automatic updates off in **Settings & updates**.
- After an update, Clario tells you whether it worked.

### Changed

- Progress bars in the app and setup follow the real download and installation instead of stopping and jumping.
- PDF reports show a readable date and time, and plain names for rule and field types.
- **Check now** shows that it is working, and when Clario last checked.
- Messages, buttons and help across the app, the PDF report and the setup use plain words.
- "Discrepancies" are now called "issues".

### Fixed

- Clario no longer gives up when it starts slowly, for example while an antivirus checks it after an update. It opens by itself when ready.
- Buttons in the setup window no longer turn white when a page changes or the installation finishes.
- The suggested session name no longer mixes with a name you are already typing.

## [0.1.2] - 2026-12-26

### Changed

- Clario is now proprietary. You may use the official installer, but the source code may not be copied or reused.
- The installer includes the new license. Third-party libraries and fonts keep their own licenses.
- The contribution terms changed to match the new license.
- Release notes are written in plain language.

### Removed

- The 0.1.0 setup file is no longer stored in the repository.

## [0.1.1] - 2026-12-25

First public pre-release of the Windows desktop app. The setup was first published on 2026-12-24 and replaced on 2026-12-25
with the fixes below. The version number is unchanged, so reinstall to get them if you downloaded it earlier.

### Fixed in the 2026-12-25 build

- Small crafted workbooks could hang the local service through one huge merged range, or bypass the row limit by omitting cell references or storing the sheet under another path.
- The uninstall option to remove saved sessions did nothing because the folder marker was never written. Existing installs get the marker on their next start.
- Importing, validating or exporting a large file no longer makes other requests report that the local service is unreachable.
- Comparing files with many unmatched rows no longer slows down quadratically.
- CSV files with a short title line above the headers can be imported.
- Hidden sheets in `.xls` workbooks are labelled, as they already were in `.xlsx`.
- Merged cells outside the data area no longer stop a sheet from loading.
- Removing a file from a session also deletes its working copy.
- Tabs and line breaks from spreadsheet cells no longer appear as character codes in PDF reports.
- PDF reports print Korean and Thai text using the fonts included with Windows.
- The update check says when only stable releases were checked and preview releases are off.
- Third-party notices include the Python license.
- Updated Rust dependencies with published security advisories (`serde_json`, `url`, `cookie`).

### Installation and updates

- Added Settings & updates with manual checks, optional startup checks, preview release selection, verified downloads, cancellation and installation confirmation.
- Added signed update manifests and interactive Windows upgrade and repair choices.
- Fully branded dark installer and uninstaller with custom controls, light logo, optional shortcuts, uninstall entry and per-user data-retention controls.

### Release hardening

- Authenticate the packaged local service and verify its identity before sending spreadsheet data.
- Keep data private to the Windows account, including machine-wide installs.
- Reject ambiguous numeric values, preserve unique column labels and support CSV delimiter/encoding detection.
- Bound workbook resources, paginate row tables and clean up failed upload batches.
- Embed Unicode fonts in PDFs and split large report rows across pages.
- Pin audited dependencies, include third-party notices and build release assets without committing binaries to the repository.
- Build downloadable Windows installation artifacts automatically after main-branch pushes.


### Added

- Compare spreadsheets (`.xlsx`, `.xls`, `.csv`) by matching rows and checking descriptions, quantities, units and prices.
- Comparison Builder for field mapping and comparison rules.
- PDF reports with a summary and every discrepancy found.
- Saved sessions that keep files, setup and results between runs.
- Light and dark themes.
- Windows installer (NSIS) for the current user or all users, with a data folder that survives updates.
- One-time offer to move or copy data from earlier development builds (`%USERPROFILE%\.clario`).

### Security

- The local backend listens on `127.0.0.1` only, rejects foreign hosts and cross-site writes, and ships with API docs disabled.

### Known limitations

- Windows only, and the setup is not code-signed yet.
- Update checks require internet connectivity; downloading and installing remain user-controlled.
- The first start can take up to a minute while the local service starts.
