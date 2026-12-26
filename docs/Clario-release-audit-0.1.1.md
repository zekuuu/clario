# Clario 0.1.1 release audit

**Audit date:** 2026-12-23 (Asia/Manila)  
**Baseline:** main, HEAD 66921c1bcb55d906ef88384b87a634944d05b00f, clean before audit, complete Git history.  
**Evidence:** C:\Users\zeank\AppData\Local\Temp\clario-release-audit-66921c1 (logs, scripts, synthetic files, isolated source and installer).

## 1. Verdict

**Not ready** for first public publication. The test suites, current GitHub CI and Windows installer build passed, but the local API trust boundary, spreadsheet integrity, data isolation and distribution notices need resolution, followed by an installed-app smoke test.

## 2. Blockers

| Finding | Location and evidence | Proposed fix | Effort |
|---|---|---|---|
| B1. The local HTTP API lacks app authentication | backend/app/main.py:19-28,65-81; backend/app/config/settings.py:30; desktop/tauri/src/lib.rs:16,75. Synthetic upload with no Origin returned 200. Foreign Origin returned 403 and foreign Host 400. A listening TCP socket alone is accepted as a backend and frontend health only checks HTTP success (frontend/src/services/apiClient.ts:124). Local callers can reach app data endpoints; other software occupying the port could receive frontend requests. | Generate a per-launch secret, pass it privately to frontend and sidecar, authenticate all data routes and verify service identity before reuse. Restrict production hosts/origins; fail clearly on occupied port. | L |
| B2. Duplicate column names silently discard spreadsheet values | backend/app/services/sheet_service.py:23-32,102-113; backend/app/services/extraction_service.py:149-191. Probe with headers item,item,blank,item (2) returned item,item (2),Column 3,item (2). Second-column value b vanished in the sample dictionary, replaced by d. Extraction uses the same header-keyed representation. | Allocate unique labels globally or key cells by column index; retain labels for display. Add regression covering explicit suffixed names and blank-label collisions. | M |
| B3. Numeric parsing silently changes values | backend/app/normalizers/number_normalizer.py:6-13; backend/app/services/extraction_service.py:75-84. Observed 1.234,50 -> 1.23450, 1e3 -> 13, abc123 -> 123, 10% -> 10 while XLSX percentage 0.12 remains 0.12. US-formatted 1,234.50 and peso amounts worked. | Define supported numeric locale and percent semantics; validate ambiguous or malformed values with explicit errors, preserve raw input, regression-test comparison equality/tolerance. | M |
| B4. Shared installation data breaks per-user privacy | backend/app/config/settings.py:13-19; desktop/tauri/installer-hooks.nsh:21-25; README.md:454. All-users installation grants Users Modify on common data and README explicitly says Windows accounts share sessions. This is confirmed statically; cross-account access was not executed. | Default to per-user data under an appropriate Windows app-data folder even for machine-wide binaries, or explicitly choose and document shared multi-user mode; migrate safely. | L |
| B5. Report output loses spreadsheet text | backend/app/reports/pdf_report_generator.py:13-45,67,197. PDF text extraction confirmed Chinese characters become ??, emoji becomes ?, peso becomes PHP. No embedded font. A single 15,000-character discrepancy generated ReportLab LayoutError instead of a PDF. | Embed licensed Unicode fonts with fallback and allow large table cells to split across pages or render bounded continuation sections. Test preservation and export failures. | M |
| B6. Distribution notices absent from declared bundle resources | LICENSE:3-10; desktop/tauri/tauri.conf.json:30-37 and tauri.bundle.conf.json:3-19; desktop/build-backend.ps1:36-50. No explicit license/notice resource or installer notice configuration. React MIT, lucide ISC, Python/Rust dependencies include copyright/license obligations and MPL-2.0 packages. Generated NSIS script has LICENSE empty, no license page; sidecar archive includes some dependency licenses but no declared project/complete bundle notices. | Inventory actual shipped Python/Rust assets, bundle project LICENSE and THIRD_PARTY_NOTICES, review MPL and font obligations. Obtain owner approval before generating. | M |
| B7. Spreadsheet size and resource controls incomplete | backend/app/services/file_service.py:80-98; backend/app/services/sheet_service.py:35-50,138-163; backend/app/extractors/excel_extractor.py:12-14; backend/app/services/extraction_service.py:149-191. 50 MB compressed upload cap is checked after multipart parsing; no uncompressed-size, cell-count or sheet-count cap. Preview loads all sheets and serializes every row. Zip-bomb behavior was reviewed statically; no destructive stress test run. | Enforce total request, decompressed archive, row/cell and concurrency limits; bound preview and parse selected sheet only. Provide explicit errors. | L |

## 3. Should fix and nice to have

### Should fix

| Finding | Location and evidence | Proposed fix | Effort |
|---|---|---|---|
| Upload failure retains files and metadata | backend/app/api/routes/files.py:21-34; backend/app/services/file_service.py:80-98. Two-file probe (valid CSV + invalid XLSX) returned 422 but added one CSV and two JSON metadata files. Deleting a synthetic saved session also left working uploads. | Roll back batch on failure; prune references/cache and working copies safely. Document retention. | M |
| CSV character and delimiter handling | backend/app/extractors/csv_extractor.py:12-16; sheet_service.py:179-190. UTF-8 BOM and ordinary Latin-1 text worked, but Latin-1 fallback cannot faithfully decode Windows-1252 punctuation. Semicolon and TSV input returned single-column data without a clear unsupported-format error. | Detect supported encodings and delimiters or explicitly reject unsupported ones before mapping. | M |
| Cached Excel formula values and hidden sheets | backend/app/services/sheet_service.py:138-163; excel_extractor.py:12-14. Workbook with visible, hidden and merged sheets uploaded successfully. Uncached formula yielded null; hidden sheet was offered; date serial with date formatting became 2024-01-01 and stored text 0001 persisted. | Display formula-cache and hidden-sheet warnings, choose hidden-sheet behavior. | M |
| Path validation ordering and Unicode filenames | backend/app/services/file_service.py:17-23,36-69,100. File IDs validated for glob recovery only, after metadata path construction; Unicode upload name became underscores. Paths stored from older versions may be absolute (settings.py:60-94). Static containment concern, no outside-file access attempted. | Validate IDs once before lookup; enforce resolved containment, retain safe Unicode display names independently of storage IDs. | M |
| Database/file transactions and concurrent PDF numbering | backend/app/database/connection.py:9-23; session_storage_service.py:90-93; session_repository.py:145-164,273-291; report_service.py:11-30. Exclusive DB lock produced 500 after 7.36s. JSON and PDF writes are separate from SQL commit; report number scans directory before write. Four independent concurrent drafts and restart after completed writes passed. | Atomic file replace, transaction/recovery strategy, conflict handling and unique report filenames. | L |
| Key matching and preview scalability | backend/app/services/validation_service.py:198-230; extraction_service.py:121-179. Key matching scans remaining rows for each record; worst-case quadratic. Large CSV upload metadata was fast, full 100k preview/matching benchmark not run. Duplicate keys paired by order; unit strings compared, no unit conversion implementation verified. | Indexed matching with explicit duplicate policy; paginated/virtualized preview and representative benchmark. | M |
| Runtime dependency advisory | backend/requirements.txt:1-9. pip-audit resolved Pillow 13.0.0, CVE-2026-137940 (GHSA-rr9w-vmjp-9cg9), no fix version reported. Affects ImageMath divide/modulo, which Clario does not call in its app code. Risk is transitive; sidecar archive listing does not contain PIL.ImageMath or _imagingmath, which sharply limits reachability in this artifact. | Monitor patched release, assess reachable surface and pin safe tested versions once available. Avoid untested major changes. | S |
| Reproducible build | backend/requirements.txt and requirements-build.txt use ranges; .github/workflows/release.yml:48-85 uses moving Rust stable and builds from latest Python resolution. npm lock and Cargo lock exist. CI/release Node 22 is within engines; audit default Node 26 is outside supported range. Python 3.12 audit matches CI. | Freeze tested Python runtime/build dependencies, enforce Cargo --locked and check package-lock root and Cargo.lock Clario version in release job. | M |
| Release workflow mutates main and stores binaries | .github/workflows/release.yml:88-145. Draft assets are created/updated before committing the 50 MB setup and checksum to default branch. A failure can leave a partial draft; protected branches may block bot push. Existing tracked 0.1.0 setup is 50,871,098 bytes. | Prefer release assets only, remove artifact-commit step by approved workflow change, clarify draft behavior; add dry-run path with no publishing or pushing. | M |
| Build script can mask copy failures | build-desktop.ps1:7-22 sets ErrorActionPreference Continue and uses Copy-Item without explicit terminating error handling. This build did produce a valid setup and the release checksum would fail if setup absent. | Make PowerShell filesystem steps terminating, check sidecar output, restore working directory in finally. | S |
| Security reporting unavailable | SECURITY.md:16-19; GitHub repo API returned private vulnerability reporting enabled=false, main protected=false, secret scanning/push protection/Dependabot security updates disabled. | Enable private reporting before publication. Configure branch protection and scanning, accounting for release automation. | S |
| Startup recovery and timeouts | frontend/src/components/layout/BackendGate.tsx:8-36 and apiClient.ts:5,49,124. Startup retry polls; API timeout of 120s can exceed 90s gate. Health probe accepts any successful response. After ready, gate no longer monitors health. Mocked dashboard error displayed after backend loss. | Short health-specific timeout, identity check, backend restart UX and explicit errors on failed upload/export. | M |
| Unsigned setup and WebView2 prerequisite | desktop/tauri/tauri.bundle.conf.json:3-19. Get-AuthenticodeSignature returned NotSigned. Tauri default downloads WebView2 bootstrapper if missing; runtime offline claim is distinct from installation. [Tauri Windows installer docs](https://v2.tauri.app/distribute/windows-installer/). | Decide code signing and whether offline installation is a requirement; document first-install internet and SmartScreen friction. | M |

### Nice to have

| Finding | Location and evidence | Proposed fix | Effort |
|---|---|---|---|
| Identifier/publisher | desktop/tauri/tauri.conf.json:3-5, bundle config; Cargo.toml:3-8. Product name Clario, identifier com.local.clario; no explicit publisher; installMode both. Generated NSIS sets MANUFACTURER to local and writes that as Publisher; install folders are LocalAppData/Clario or Program Files/Clario. | Decide io.github.zekuuu.clario before first public release and test migration for earlier builds. Verify publisher displayed in Windows. | M |
| CSP/capability | desktop/tauri/tauri.conf.json:27; capabilities/default.json:6. Only unsafe-inline is style-src; connect-src permits self and loopback 127.0.0.1:8766 and localhost:8766. core:default only, no granted shell/fs plugin permissions. | Review inline styling and tighten CSP if feasible; retain only needed core permissions. | S |
| Stale release workflow example | .github/workflows/release.yml:3 still uses v0.1.0 as example. README corrected. | Update when revising workflow, subject to approval. | S |
| Dead/placeholder modules | knip found unused src/components/validation/index.ts and src/utils/formatters.ts, four unused exports, 13 unused exported types; no unused dependency flagged. Backend corrected_copy_service.py and normalization_service.py are explicit placeholders, legacy validators coexist with rule engine. | Remove only after checking intended future use and imports. | S |
| History hygiene | History contains old frontend tsbuildinfo files; current .gitignore covers them. Tracked installer is intentional under current workflow. | Avoid additional binaries in Git if release-only assets chosen; do not rewrite published history casually. | S |

## 4. Passed checks and test evidence

### Environment and version/release baseline

- Windows 11 Home Single Language 10.0.26300; PowerShell 5.1.26100.10248, pwsh 7 unavailable. Default Python 3.14.6; audit used isolated uv CPython 3.12.13. Node 26.5.0 and npm 11.17.0, outside package engines (>=20 <25). Rust 1.96.0 / Cargo 1.96.0 found under user cargo bin and added to build PATH. Visual Studio installed. NSIS downloaded by Tauri build.
- Git status initially clean, main at HEAD above, full clone, origin github.com/zekuuu/clario. v0.1.0 tag exists. GitHub release list returned a draft v0.1.0; no published release. Patch applied across commits including 66921c1, 2a807da, 491265d, 4ff0a55 and 70f2878.
- All seven version fields are 0.1.1, including Cargo.lock clario entry (506-507), npm lock top-level and root package. Release note template {{VERSION}} consistent. CHANGELOG labels 0.1.1 Unreleased. README had stale tag example corrected in Phase 4. Installer basename Clario_<version>_x64-setup.exe agrees across build, workflow, notes and README.
- GitHub CI exact HEAD passed, previous CI also passed. [CI run](https://github.com/zekuuu/clario/actions/runs/51261680256). Dependabot config present; earlier npm Dependabot update run failed.
- All community files present: MIT LICENSE (copyright 2026 Zean Kurt Balboa), README, SECURITY, CONTRIBUTING, CHANGELOG, bug/feature templates, PR template, Dependabot config. No wording change to license or policy.

### Commands and counts

| Command (isolated archived HEAD) | Run 1 | Run 2 | Evidence |
|---|---:|---:|---|
| npm ci | 0 | — | 326 added, 333 audited; engine warning Node 26 and deprecated ESLint 9 warning |
| Python venv and pip install -r requirements-dev.txt | 0 | — | Python 3.12.13, dependency install successful, requirements are ranges |
| python -m pytest -q -W error::SyntaxWarning | 0 / 61 passed | 0 / 61 passed | backend-1.log, backend-2.log; Starlette TestClient/httpx deprecation warning |
| npm run typecheck | 0 | 0 | frontend-typecheck-1/2.log |
| npm run lint | 0 | 0 | frontend-lint-1/2.log |
| npm test | 0 / 7 passed | 0 / 7 passed | frontend-test-1/2.log |
| npm run build | 0 | 0 | Vite 1652 modules, JS 496.77 kB, CSS 65.37 kB |
| npm run e2e (pinned browser) | 1 / 7 failed at browser launch | 1 / 7 failed at browser launch | frontend-e2e-1/2.log, missing Playwright browser |
| npm run e2e -- --config audit-playwright.config.ts | 0 / 7 passed | 0 / 7 passed | e2e-system-1/2.log; system Chrome executable, temp config in isolated copy only |
| npm audit --package-lock-only --json | 0 / 0 vulnerabilities | — | npm-audit-all.json |
| npm audit --package-lock-only --omit=dev --json | 0 / 0 vulnerabilities | — | npm-audit-prod.json |
| python -m pip_audit -r requirements.txt --format json | 1 / 1 advisory | — | pip-audit.json, Pillow advisory above |
| cargo metadata --locked --filter-platform x86_64-pc-windows-msvc | 0 | — | cargo-windows.json, offline attempt failed missing cache then online passed |
| npx --yes knip --no-exit-code | 0 | — | knip.log; informational findings above |
| PowerShell Parser.ParseInput/ParseFile | 0 syntax errors | — | All six multiline release blocks, build-desktop.ps1, desktop/build-backend.ps1, run-dev.ps1 |
| Version block with v0.1.1; checksum block; v0.1.0 negative check | passed | — | Isolated PS 5.1 execution: version 0.1.1 accepted, old tag rejected, checksum matches path |
| build-desktop.ps1 | 0 (native build completed) | — | desktop-build.log: PyInstaller, Rust release and NSIS succeeded |

No differences between paired suite outcomes. Original Playwright failures are repeatable environment failures, not application assertions. The browser workaround passed twice. Logs retain failure output verbatim (PowerShell may wrap stderr in NativeCommandError). UI probes initially had an ambiguous test locator, and Python probes initially had console encoding and test-model field errors; corrected throwaway scripts passed. No repo tests modified.

### Synthetic behavior

| Area | Observed evidence |
|---|---|
| Upload integrity | Empty 415; header-only 200 with 0 samples; single data row 200; corrupted ZIP 422; wrong XLSX signature 415; .xlsm 415; password-protected XLSX 415; true legacy .xls 200 and leading zero preserved. |
| Large files | 100,002 CSV rows (400,013 bytes) and 110,001 rows (11,330,009 bytes) both uploaded 200. Only metadata inspected. |
| Headers and sheets | Blank/merged/ordinary duplicate headers supported, explicit duplicate collision loses data (B2); multiple sheets and hidden sheet found; formula without cache null; date serial formatted date. |
| CSV and numbers | BOM, ordinary Windows-1252 Latin-1 subset, Unicode/emoji, spaces, leading zeros observed in header samples. Locale, percent, malformed numeric and delimiter failures above. |
| Comparison | Existing backend rule tests cover compare/formula/required/duplicate, blank keys, missing sides, repeated headers and text normalization. Direct numeric tolerance 1.005 vs 1.00 at 0.005 passed; zero vs null false; normalized text EA vs ea passed; exact kg vs g false. Unit conversion not verified. |
| PDF | 0 discrepancies produced 2 pages, 1,000 produced 219 pages; Unicode file path with spaces accepted. No embedded font and Unicode degradation confirmed by pypdf. 15,000-character value raises LayoutError. Formula-like strings remain literal PDF text; generator XML-escapes markup. No CSV export implemented; highlighted-copy service is placeholder, so spreadsheet formula-injection export risk is currently not applicable. |
| Persistence | Draft 201, reopen 200, cache-clear reopen 200, delete 204 and then 404. Four concurrent drafts returned 201; killed source backend after writes and restarted, all four sessions reopened 200. Simulated legacy SQLite schema added three columns successfully. Locked DB returned 500. |
| Security | Foreign Origin write 403; foreign Host 400; allowed Tauri origin 200; absent Origin 200. Docs and OpenAPI 404 with default settings. Binding restricted to localhost/127.0.0.1 by settings; actual source backend tested on an isolated random loopback port. Explicit absence of Host, PUT/PATCH/DELETE matrix and packaged environment overrides not exercised. |
| UI | Real Chrome (mock API): startup screen before health recovered, empty dashboard, light/dark switch, tab focus sequence, 1024/819/683 CSS width without document-level overflow, backend-failure alert. Two screenshots outside repo. Existing E2E covers session workflow, legacy data prompts, reopen and adding files. UI browser requests observed only localhost and 127.0.0.1. Actual WebView2 and display scaling require Windows smoke. |

### Static security, privacy and dependency evidence

- No obvious outbound application traffic in tracked source or built dist. Frontend fetch uses configured loopback API, system fonts; packaged CSP limits connection origins. Dist contained W3C namespace strings, React/React Router documentation strings and Tailwind license URL; these are not active outbound fetches. Dynamic native monitoring and WebView2 runtime/installer network behavior remain unverified. Workbook parsers load local files, XLSX data_only at inspection, external links not explicitly disabled; external-link workbook runtime behavior not verified.
- SQLite repository statements use bound parameters where user values supplied; migration adds columns, legacy absolute paths supported. File IDs generated with UUID, 50 MB uploaded-file cap, signatures checked, filenames sanitized; see findings for limits, metadata and containment. Source sidecar parent watchdog and taskkill process-tree cleanup reviewed; packaged crash recovery remains unverified.
- Secret fallback: git grep on HEAD and git log --all -G across tracked history scanned common private key, GitHub, AWS, API token and credential patterns, no matching tracked text or commits. gitleaks/trufflehog absent. No tracked real spreadsheets, SQLite databases, logs or .env files found, only .env.example, old history-only tsbuildinfo and tracked installer. Ignored personal/sample data not opened. Regex is limited and does not inspect binary or all secret formats.
- Licenses: npm production lock entries MIT and ISC (lucide-react); Python runtime mostly MIT/BSD/Apache, numpy multi-license BSD-3-Clause/0BSD/MIT/Zlib/CC0, Pillow MIT-CMU, certifi MPL-2.0 in resolved environment (absent from sidecar archive listing). PyInstaller GPL exception permits bundling separately licensed dependencies [PyInstaller license](https://pyinstaller.org/en/stable/license.html). Rust Windows metadata includes five MPL-2.0 crates (cssparser, cssparser-macros, dtoa-short, option-ext, selectors), Unicode-3.0 ICU crates and permissive alternatives. Metadata includes build/transitive crates. PyInstaller archive viewer exited 0: Pillow core, openpyxl, xlrd, numpy/OpenBLAS DLL and several bundled license files including numpy, click, ReportLab Bitstream Vera and pydantic were present. Certifi and vulnerable Pillow ImageMath module were absent from the archive listing. Generated NSIS script specifies LICENSE empty and downloadBootstrapper, with empty embedded WebView2 bootstrapper path. Complete linked/copied material and notices still need verification. Cargo audit command unavailable.
- Docs local link targets all resolved when checked. External GET checks: 200 for GitHub Releases, CI, issue chooser, advisory page, React, Vite, Tauri, Tailwind, TypeScript, FastAPI, SQLite, semver and several badges/icons. Nine CDN/vendor requests timed out (see static.log), no confirmed broken remote links. Advisory page HTTP 200 does not imply private reporting enabled. Loopback URLs and workflow referenced commands align with scripts. No coverage configuration was present; tests touch importer, comparison, PDF, security, path handling but miss collision/locale/full Unicode/huge data/auth/lock and crash cases.
- .gitignore covers node_modules, dist, target, tsbuildinfo, Python caches/venvs, .env, db/sqlite3, backend data/logs/build, Playwright reports, sample_files and backend sidecar binaries. releases/ intentionally tracked by workflow; current 0.1.0 executable remains. No new generated files are tracked. Old procurement-validator names are compatibility env aliases; no leaked old product name in active UI/report headers noted.

### Build artifact

Built with archived unmodified HEAD. The script printed Finished 1 bundle and Setup copied to releases/0.1.1. Size 51,903,682 bytes (49.50 MiB). Authenticode NotSigned.

Installer: C:\Users\zeank\AppData\Local\Temp\clario-release-audit-66921c1\source\releases\0.1.1\Clario_0.1.1_x64-setup.exe

SHA-256: 5829a67868c011064e8ae89083721de2d877a6b62385294f29c0b9c00970a405

Checksum file generated using the exact workflow block, same basename plus .sha256. Build tool wrapper later returned 1 when it looked for a relative releases path after build-desktop.ps1 changed cwd; captured build exit was 0 and absolute artifact independently verified. The artifact is for audit only and predates documentation edits (no runtime code changed).

## 5. Not verified

| Check | Why / responsible party |
|---|---|
| Packaged application launch, PDF export through installed UI, real NSIS install/uninstall/upgrade and clean user profile | No isolated clean Windows profile was available. Tool execution approval blocked the attempted packaged-app launch command. Build is verified; owner should smoke-test in Windows Sandbox/VM using checklist below. |
| Exact release.yml execution in PowerShell 7/GitHub tag runner, draft upload and default-branch push | pwsh unavailable; parsed and ran safe version/checksum blocks using PS 5.1. GitHub mutation explicitly prohibited. Owner to verify using dry-run/fork after approval. |
| Cargo vulnerabilities and complete installed license SBOM | cargo-audit unavailable; Windows-target metadata resolved. Sidecar archive listing and generated NSIS script inspected; actual installed files and exact library-level complete notices must be checked before distribution. |
| Full secret scanner, all external docs links | gitleaks/trufflehog absent, Git grep fallback limited. Timed-out CDN links require retry; no confirmed broken link. Owner/CI can run dedicated scanner. |
| Real WebView2, no outbound native calls, OS scale/contrast | Source/dist and mocked Chrome network checked; actual WebView2, native network traces, Windows 125%/150%, all screen contrasts and full focus order not verified. Owner in clean VM. |
| Stress and uncommon formats | 100k upload metadata only; full preview/validation performance, archive expansion limits, external links, disguised macro content, corrupted DB recovery, same-session concurrent export, interrupted mid-write (kill was after completed writes), and overwrite race not dynamically verified. More focused synthetic tests required. |
| Additional UI edge cases | Upload/export failure toast, very long filename layout, actual minimum window, accessibility contrast and long-description UI not exhaustively verified. Existing mocked workflows and additional dashboard probe passed. |
| Windows-specific sidecar/installer | Non-ASCII Windows account, OneDrive path, long install path, actual firewall prompt, unsigned SmartScreen and antivirus, WebView2 missing/offline, per-user/all-users, uninstall choice, upgrade, legacy folder migration within installer, second actual instance, occupied port, parent crash, actual publisher and folder ACL need clean-profile smoke. |

## 6. Decisions for owner

1. Approve B1–B7 remediation before tag. Recommendation: address authentication, header uniqueness, numeric semantics, report fidelity, resource limits and per-user data isolation before first public release.
2. Choose identifier. Recommendation: io.github.zekuuu.clario before the first public release; explicitly handle earlier installer data.
3. Choose numeric/CSV conventions, hidden sheets, uncached formula handling and Unicode PDF coverage. Recommendation: reject ambiguous inputs with visible errors, preserve raw values.
4. Approve THIRD_PARTY_NOTICES and packaging LICENSE; review actual bundled licenses and copyright owner text. Recommendation: include them before publication. Existing copyright left intact.
5. Decide whether all-users installations should share sessions. Recommendation: separate per-Windows-user data.
6. Approve workflow changes. Recommendation: release-only assets, no automated commits of large binaries, matching lock versions, test/build gates, optional dry-run, checksum and draft.
7. Choose GitHub settings. Recommendation: enable private vulnerability reporting, scanning and protected main; review bot behavior under protection.
8. Choose signing and offline installer requirements. Recommendation: clearly describe unsigned status, sign if feasible, use explicit WebView2 installation policy.
9. Decide what to do with old v0.1.0 draft/tag/installer. Recommendation: leave tag/history intact until explicit decision; close/remove draft only with owner approval, publish only tested new tag.

## 7. Working-tree edits

Only pre-authorized documentation corrections were made after read-only audit/testing and the decision question was presented. No commits, pushes, tags, releases, settings, workflow or installer/code edits. git diff --check passed. To undo these edits:

```powershell
git restore -- README.md CONTRIBUTING.md docs/architecture.md
```

Exact diff follows.
```diff
diff --git a/CONTRIBUTING.md b/CONTRIBUTING.md
index cb34c17..b9bd8d0 100644
--- a/CONTRIBUTING.md
+++ b/CONTRIBUTING.md
@@ -5,7 +5,7 @@ large pull request. Bug reports and suggestions are always welcome.
 
 ## Set up
 
-Follow **Getting Started** in the [README](README.md): Windows, Python 3.12+, Node.js 20-24 and the Rust toolchain for Tauri.
+Follow **Getting Started** in the [README](README.md): Windows, Python 3.12–3.14, Node.js 20–24 and the Rust toolchain for Tauri.
 
 ## Before you open a pull request
 
diff --git a/README.md b/README.md
index f1c504c..bddc2c8 100644
--- a/README.md
+++ b/README.md
@@ -428,7 +428,7 @@ Versions before the installer kept their data in `~/.clario`. On first start the
 
 # Getting Started
 
-Requirements: Windows, Python 3.12+, Node.js 20–24, and the Rust toolchain for Tauri.
+Requirements: Windows, Python 3.12–3.14, Node.js 20–24, and the Rust toolchain for Tauri.
 
 ```powershell
 # Backend
@@ -438,7 +438,7 @@ python -m venv .venv
 
 # Frontend
 cd ..\frontend
-npm install
+npm ci
 
 # Run backend + desktop shell together (from the repo root)
 cd ..
@@ -449,7 +449,7 @@ cd ..
 
 To build the installer, run `.\build-desktop.ps1` from the repo root. It packages the backend with PyInstaller into a sidecar (`desktop/tauri/binaries/`), then runs `tauri build` with `desktop/tauri/tauri.bundle.conf.json`, producing a single `Clario_<version>_x64-setup.exe`, copied to `releases/<version>/`.
 
-GitHub releases: bump the application versions, commit, then push a matching tag (`git tag v0.1.0 && git push origin v0.1.0`). The Release workflow builds the setup, attaches it and its SHA-256 checksum to a draft pre-release, and commits both files to `releases/<version>/` on the default branch. Publish the draft from the GitHub Releases page. The packaged app starts the backend itself, shows the window once `/health` answers, and stops the backend when it exits; the backend also exits on its own if the app process dies.
+GitHub releases: bump the application versions, commit, then push a matching tag (`git tag v0.1.1 && git push origin v0.1.1`). The Release workflow builds the setup, attaches it and its SHA-256 checksum to a draft pre-release, and commits both files to `releases/<version>/` on the default branch. Publish the draft from the GitHub Releases page. The packaged app starts the backend itself, shows the window immediately with a startup screen until `/health` answers, and stops the backend when it exits; the backend also exits on its own if the app process dies.
 
 The setup wizard lets the user choose the install folder and whether to install for themselves (no admin rights) or for everyone (Program Files). For an all-users install, setup grants the Users group write access to the `data` folder only, and every Windows account on that PC shares the same sessions. Updates and uninstalls keep the `data` folder unless the user ticks **Also delete my sessions and reports** in the uninstaller (hooks: `desktop/tauri/installer-hooks.nsh`).
 
diff --git a/docs/architecture.md b/docs/architecture.md
index 84b6843..bb77bdb 100644
--- a/docs/architecture.md
+++ b/docs/architecture.md
@@ -4,7 +4,7 @@
 
 Tauri hosts a Vite-built React single-page application. Pages compose reusable components; feature logic belongs under `frontend/src/features`, network calls under `services`, and cross-page types under `types`. Core validation must never run in React.
 
-In release builds the Tauri shell launches the PyInstaller-built backend as a sidecar (`desktop/tauri/src/lib.rs`), waits for `/health` before showing the window, and kills the process tree on exit. The backend is started with `--parent-pid` and exits if the shell dies. In development `run-dev.ps1` runs the backend with `--reload` instead.
+In release builds the Tauri shell launches the PyInstaller-built backend as a sidecar (`desktop/tauri/src/lib.rs`), shows the window immediately with a startup screen until `/health` answers, and kills the process tree on exit. The backend is started with `--parent-pid` and exits if the shell dies. In development `run-dev.ps1` runs the backend with `--reload` instead.
 
 Tauri starts with only `core:default` permissions. The content security policy permits the packaged UI and the loopback backend. File-system or dialog permissions should be added only when a concrete workflow requires them.
 
```

## 8. Next steps to release

1. Review decisions above and authorize fixes. Resolve blockers; rerun focused regressions and the complete suites twice using Node 22, Python 3.12 and locked dependencies.
2. Re-audit dependencies and licenses, then build from a clean verified commit. Check SHA-256 and signature. Enable recommended GitHub settings only after approval.
3. In a disposable Windows Sandbox/VM or clean profile, execute the installer smoke:
   1. Start without WebView2 if possible, check online and offline install behavior, SmartScreen prompt, installer publisher and scope. Verify checksum before running.
   2. Install Just me into a path with spaces/non-ASCII characters. Check startup, loopback-only listener and empty state. Run at 100%, 125%, 150% and minimum window size. Use keyboard and both themes.
   3. Import synthetic CSV/XLS/XLSX, compare two files with one expected discrepancy, export Unicode PDF, verify expected data and text. Exercise failed upload/export and long filename.
   4. Close and relaunch, reopen data; launch twice and verify single instance; close and check port freed. Crash shell and check no orphan; occupied port must give a clear error.
   5. Test legacy migration using a synthetic old .clario folder, upgrade in place with a prior build, and confirm app data persists.
   6. Test all-users install with two disposable accounts and check intended permissions. Uninstall with data retained, reinstall and reopen; repeat with explicit delete-data option and verify only owned marked folder removed.
   7. Repeat on a OneDrive-redirected/non-ASCII profile and long paths. Capture screenshots, logs and network connections; check no document data leaves machine.
4. Test release.yml without publishing: with approval, use a temporary fork or workflow_dispatch dry-run that runs version/test/build/checksum and uploads artifacts to Actions only. Inspect installer basename, checksum content, exact commit/tag, exit status and logs. Do not run gh release or default-branch push in dry-run.
5. Once all blockers and smoke gates pass, review final diff, commit through owner-approved action, wait for exact-HEAD CI, then owner explicitly authorizes creating and pushing the matching tag.
6. Review generated draft, verify checksum against its attached installer and confirm pre-release status. Publish only after explicit approval.

### Evidence index

All logs and probes remain under C:\Users\zeank\AppData\Local\Temp\clario-release-audit-66921c1. Key files: backend-1.log, backend-2.log, frontend-*.log, e2e-system-1.log, e2e-system-2.log, ui-probe.log, ui-probe-retry.log, probes.log, probes-utf8.log, probes2.log, probes2-retry.log, desktop-build.log, static.log, pip-audit.json, npm-audit-all.json, npm-audit-prod.json, cargo-windows.json, sidecar-contents.log and knip.log. Generated NSIS source is in source/desktop/tauri/target/release/nsis/x64/installer.nsi.

