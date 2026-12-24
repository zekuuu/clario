# Security Policy

## Supported versions

Clario is in pre-release. Only the latest published release receives security fixes.

| Version | Supported |
| ------- | --------- |
| Latest release | Yes |
| Older releases and development builds | No |

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**
(<https://github.com/zekuuu/clario/security/advisories/new>).

Include what you found, the Clario version, how to reproduce it, and the impact you expect. Fixes are released as a new version,
and the advisory is published once a fix is available.

## Scope

Clario runs entirely on the user's PC. The desktop app starts a local FastAPI service that listens on `127.0.0.1` only,
authenticates packaged API requests with a per-launch credential and rejects requests from foreign origins and hosts. Spreadsheet data stays on the PC. Reports are most useful when they cover:

- another web page or local process reaching the backend API
- reading or writing files outside the Clario `data` folder (path traversal, unsafe file names)
- crafted spreadsheets that crash, hang or execute code in the importer
- installer or uninstaller behaviour that deletes data it does not own

## Installer and code signing

The Windows setup is not code-signed yet, so SmartScreen may warn on first run. Each release publishes a SHA-256 checksum
file next to the setup; compare it with `Get-FileHash .\Clario_<version>_x64-setup.exe -Algorithm SHA256` before installing.
