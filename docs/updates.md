# Application updates

## User controls

Clario checks the public Clario GitHub release list when it opens and every 6 hours while it is open, or after 15 minutes when a check fails. A newer version is downloaded in the background, with nothing shown, and its signature is verified. When it is ready, one notice appears in the corner without taking focus.

- On the home screen Clario installs the update and restarts by itself after 30 seconds. **Later** stops this until the next start.
- Anywhere else, or when fields or rules have not been run yet, Clario waits for **Restart now** so no work is lost.
- A personal install (**Only me**) updates with no administrator prompt. An **All Windows users** install always waits for a click, then Windows asks for permission.
- Setup asks no questions. It shows a progress bar, closes itself and reopens Clario, usually within a minute.
- After the restart Clario says whether the update worked. If setup fails, it puts the previous version back and reopens it.

**Update automatically** in **Settings & updates** turns all of this off. **Check now** still works, and then **Update now** downloads and installs. **Get early versions** includes GitHub pre-releases.

Versions 0.1.1 and 0.1.2 do not check by themselves unless **Check at startup** was turned on, and they open the setup window to install.

A normal fresh installation lets the user choose scope, folder, Start menu shortcuts, desktop shortcut and whether to launch Clario. An existing installation offers an in-place upgrade (or same-version repair) with its existing location and shortcut choices preserved. A separate clean reinstall option is available. Changing installation scope requires removing the existing installation first. In-place downgrades are disabled. The uninstaller is available in the installation folder and the Start menu when shortcuts are enabled, and can be opened from Settings. Saved data is kept by default. Per-user uninstall can optionally remove the marked personal data folder. Machine-wide uninstall preserves each user's data.

## Publishing signed updates

Clario uses the Tauri updater public key in tauri.conf.json. The updater performs version-bound signature verification before installation. The public key is safe to distribute with the app. Store the corresponding private key and password securely, outside the source tree. Preserve this identity for future releases.

The local build script reads the encrypted signing identity from %LOCALAPPDATA%\ClarioBuildSigning by default, or accepts the standard Tauri signing environment variables. The private key and password must never be committed. The release workflow reads the GitHub Actions secrets TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD. A tagged release fails if its signing identity is missing. Main-branch pushes and manual workflow runs produce downloadable build artifacts, unsigned if the signing identity is unavailable.

After a signed build, the release directory contains the Windows setup, SHA-256 checksum, .sig updater signature and latest.json manifest. The manifest advertises the signed Windows x64 installer under the matching release tag. Upload all four assets together to the draft. Only published releases are offered for updates. GitHub pre-releases are offered only to people who turned on **Get early versions**.

Test an upgrade by installing an earlier build signed by the same update identity, publishing a newer test release only in an authorized test environment, checking for updates, cancelling a download, redownloading, installing and verifying saved session persistence. Also test running the newer setup directly, same-version repair, uninstall with data retained and explicit per-user removal. A Windows Authenticode signing certificate is separate from the Tauri updater signing key.

Reference: https://v2.tauri.app/plugin/updater/
