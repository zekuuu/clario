# Changelog

All notable changes to Clario are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/).

## [0.1.1] - Unreleased

First published pre-release of the Windows desktop app. (A `v0.1.0` tag was created earlier but never released.)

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
- No automatic updates: download new versions from the Releases page.
- The first start can take up to a minute while the local service starts.
