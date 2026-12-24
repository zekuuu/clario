<div align="center">

<img src="https://raw.githubusercontent.com/zekuuu/clario/main/frontend/public/assets/clario-logo_dark.png" width="96" alt="Clario logo">

# Clario {{VERSION}}

**Compare, validate and audit spreadsheet data on your own PC.**

</div>

> [!NOTE]
> This is a pre-release. It works end to end, but it is still early. Please report problems in [Issues](https://github.com/zekuuu/clario/issues).

## Download

<p align="center">
<a href="https://github.com/zekuuu/clario/releases/download/v{{VERSION}}/Clario_{{VERSION}}_x64-setup.exe"><img src="https://raw.githubusercontent.com/zekuuu/clario/main/.github/assets/download-windows.svg" alt="Download Clario {{VERSION}} for Windows" width="300"></a>
</p>

Each release also has a `.sha256` file. To check your download, run `Get-FileHash .\Clario_{{VERSION}}_x64-setup.exe -Algorithm SHA256` in PowerShell and compare the result with that file.

## What Clario does

- **Compare spreadsheets:** match rows across files and check descriptions, quantities, units and prices.
- **Build your own checks:** map fields between files and set the comparison rules in the Comparison Builder.
- **Export reports:** save a PDF with the summary and every discrepancy found.
- **Pick up where you left off:** sessions keep your files, setup and results.
- **Stays on your PC:** spreadsheet files, sessions and reports stay local. Optional update checks contact GitHub.

## Install

1. Download and run the setup.
2. Choose **Only me** or **All Windows users**. Windows may request elevation.
3. Choose the installation folder and shortcuts, or keep the defaults. If Clario is already installed, the wizard offers an in-place update or maintenance.
4. Start Clario from the Start menu.

> [!IMPORTANT]
> The setup is not code-signed yet, so Windows SmartScreen may show "Windows protected your PC". Click **More info**, then **Run anyway**. Some antivirus programs may also flag it.

## Where your data is stored

Sessions, uploaded copies and reports are kept in `%LOCALAPPDATA%\Clario\data`, private to your Windows account.
- **Updating:** installing a new version over the old one keeps your data.
- **Uninstalling:** your data is kept unless you explicitly remove the marked data folder in a per-user uninstall.
- **Everyone on this PC:** the binaries are shared, but each Windows account has its own sessions. Machine-wide uninstall keeps personal data.
- **WebView2:** installation needs internet access if the runtime is missing.

Used an earlier development build? Clario finds the old data in `%USERPROFILE%\.clario` on first start and offers to **move** it, **copy** it, or **start fresh**.

## Known limitations

- Windows only.
- Use Settings & updates in Clario for signed updates. Automatic startup checks and preview releases are optional.
- The first start can take up to a minute while the local service starts.
