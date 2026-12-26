# Clario 0.1.1 remediation

Working-tree changes follow the findings in Clario-release-audit-0.1.1.md. No commits, tags, pushes, release publication, or repository setting changes were made.

| Audit item | Implementation |
|---|---|
| B1 local trust boundary | Per-launch random token passed from Tauri to sidecar via environment and returned through the local app command. Frontend verifies challenge HMAC and service/version before sending any API data. Protected routes require bearer credential in packaged mode; production origins/hosts restricted; docs disabled in packaged mode. Retry can restart the owned stopped backend. |
| B2 header collision | Globally unique, case-insensitive header labels. |
| B3 numbers | Strict numeric syntax, thousands/decimal conventions, exponents and percentage fractions. Invalid mapped numeric values stop validation with file/row details. |
| B4 data location | Private LocalAppData/Clario/data folder for each Windows user, both install scopes. Machine-wide uninstall preserves personal sessions; per-user uninstall explicit marked-folder removal. Existing data preserved. README explains migration from custom earlier folders. |
| B5 report fidelity | Bundled OFL Noto fonts with fallback, valid UTF-16 ToUnicode map for non-BMP characters, row splitting for lengthy details. Unsupported code points displayed explicitly. |
| B6 notices | Generated npm/Python/Rust license inventory and license texts, bundled project license and Noto font license files. |
| B7 limits | Combined 105 MB HTTP request limit, 50 MB/file, 200 MB expanded XLSX archive, 50 sheets, 200k rows, 500 columns and 2m cells per sheet. Inspect actual XLSX cell coordinates, reject macros, select sheet for extraction, paginate frontend tables and index match keys. |
| Upload cleanup | Failed multipart batches discard their own working files and metadata; session deletion prunes unreferenced working copies. |
| CSV/Excel | Detect UTF-8/Windows-1252 and comma/semicolon/tab. Hidden sheet labels and formula-cache caveat. |
| Paths and persistence | Validate IDs before metadata lookup, retain Unicode names, constrain restored data and session/report paths. Atomic JSON and PDF generation, serialized report numbering, recoverable DB error response. |
| Dependencies | Pin audited dependency versions, constraints, exclude Pillow ImageMath from sidecar, lock Cargo build. |
| Release | Check both lockfile versions, dry-run artifact job with read permissions, tagged upload in isolated write-permission job, no artifact commits, CI includes frontend build, explicit PowerShell error checks. |
| Identifier/CSP | io.github.zekuuu.clario, explicit Clario contributors publisher, IPC origins for credential exchange, inline styling restricted to style attributes. |
| Repo/docs | Future release artifacts ignored; original tracked historical setup remains. Updated docs and changelog; bundled notices. |

## Verification so far

- Backend pytest: 76 passed, syntax warnings treated as errors.
- Frontend typecheck, ESLint, Vitest 7 passed, Vite production build successful.
- Playwright: 7 passed with installed Chrome, one worker (initial seven-worker runs timed out loading pages on this busy machine).
- PDF synthetic report: actual text extraction confirmed Chinese, peso and emoji, 15,000-character discrepancy generated a five-page PDF.
- Rust cargo check --locked succeeded.
- npm full and production audit: 0 vulnerabilities.
- CI/release YAML and PowerShell scripts parsed, no syntax errors.
- Python audit previously found Pillow CVE-2026-137940 with no fix version. Mitigated via excluding the affected modules; advisories still apply to the installed Python dependency version.

## Remaining release gates

- Installer build and sidecar inventory completed; results are recorded below.
- Clean-profile installation, signed/unsigned Windows behavior, WebView2, upgrade, uninstall, real application window launch, port conflicts and UI scaling require a disposable Windows profile.
- GitHub settings changes require explicit permission for the individual settings; old draft and tags remain owner decisions.
- Code signing requires a signing identity/certificate.
- Cargo advisory scanner unavailable. Full installed artifact dependency verification and formal license review are still needed.
- Atomic individual writes and report serialization reduce persistence risk; full crash consistency across SQLite and multiple filesystem transactions and stress testing remain to be verified.

## Final build and packaged sidecar verification

- Windows installer build completed with native exit code 0. The first attempt failed because PyInstaller resolved the font data path relative to its generated spec directory. The build script now passes an absolute font path; the retry succeeded.
- Installer: D:\zeank\Desktop\Projects\clario\releases\0.1.1\Clario_0.1.1_x64-setup.exe
- Size: 56,787,038 bytes (54.16 MiB). SHA-256: a22252739e3ce10e7d75b29ed429969321d8de6a0f6b83ee4de585f1844303d5. Matching .sha256 file exists. The installer remains unsigned.
- Packaged sidecar archive inventory confirmed all three Noto font files and their licenses, and no PIL.ImageMath/_imagingmath modules.
- Packaged sidecar live smoke (isolated synthetic data and random loopback port) exited 0: challenge proof, unauthenticated route rejection, authenticated route success, disabled docs, Unicode PDF, and session persistence.
- Latest source tests: 76 backend tests, Node 22.24.0 typecheck/lint/build/Vitest (7 passed), Chrome Playwright on Node 22.24.0 (7 passed) and earlier serial run (7 passed). Both npm audits returned zero vulnerabilities. Lock-checked Rust and release build passed.
- The tool policy rejected the Tauri shell/UI launch command again; real application window authentication and clean-profile install/upgrade/uninstall remain to be smoke-tested. The packaged sidecar was independently launched and tested successfully.
- Evidence logs are under the user TEMP directory, prefixed clario-fix-, with packaged smoke under TEMP/clario-fixed-sidecar-smoke.

