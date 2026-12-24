# Application updates

## User controls

Open **Settings & updates** in the sidebar. Manual checks contact the public Clario GitHub release list. Startup checks are off until enabled, and preview releases are separately opt-in. A newer release includes its version, size and release notes. Downloading verifies the signed installer; the user can cancel, discard the download, close settings and install later. Installation asks for confirmation and opens the interactive Windows setup. Unsaved comparison setup is identified before Clario closes.

A normal fresh installation lets the user choose scope, folder, Start menu shortcuts, desktop shortcut and whether to launch Clario. An existing installation offers an in-place upgrade (or same-version repair) with its existing location and shortcut choices preserved. A separate clean reinstall option is available. Changing installation scope requires removing the existing installation first. In-place downgrades are disabled. The uninstaller is available in the installation folder and the Start menu when shortcuts are enabled, and can be opened from Settings. Saved data is kept by default. Per-user uninstall can optionally remove the marked personal data folder. Machine-wide uninstall preserves each user's data.

## Publishing signed updates

Clario uses the Tauri updater public key in tauri.conf.json. The updater performs version-bound signature verification before installation. The public key is safe to distribute with the app. Store the corresponding private key and password securely, outside the source tree. Preserve this identity for future releases.

The local build script reads the encrypted signing identity from %LOCALAPPDATA%\ClarioBuildSigning by default, or accepts the standard Tauri signing environment variables. The private key and password must never be committed. The release workflow reads the GitHub Actions secrets TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD. A tagged release fails if its signing identity is missing. Main-branch pushes and manual workflow runs produce downloadable build artifacts, unsigned if the signing identity is unavailable.

After a signed build, the release directory contains the Windows setup, SHA-256 checksum, .sig updater signature and latest.json manifest. The manifest advertises the signed Windows x64 installer under the matching release tag. Upload all four assets together to the draft. Only published releases are offered for updates. GitHub preview releases require the user's preview preference.

Test an upgrade by installing an earlier build signed by the same update identity, publishing a newer test release only in an authorized test environment, checking for updates, cancelling a download, redownloading, installing and verifying saved session persistence. Also test running the newer setup directly, same-version repair, uninstall with data retained and explicit per-user removal. A Windows Authenticode signing certificate is separate from the Tauri updater signing key.

Reference: https://v2.tauri.app/plugin/updater/
