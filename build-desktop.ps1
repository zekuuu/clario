param(
    [string] $PythonPath,
    [switch] $ReuseBackend,
    [switch] $Unsigned,
    [string] $OutputDirectory
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
& (Join-Path $root "desktop\ensure-rust.ps1")
& (Join-Path $root "desktop\build-installer-ui.ps1")
$python = if ($PythonPath) { $PythonPath } else { Join-Path $root "backend\.venv\Scripts\python.exe" }

if ($ReuseBackend) {
    $rustInfo = & rustc -vV
    if ($LASTEXITCODE -ne 0) { throw "rustc failed." }
    $triple = ($rustInfo | Select-String "^host:").ToString().Split(" ")[1].Trim()
    $sidecar = Join-Path $root "desktop\tauri\binaries\clario-backend-$triple.exe"
    if (!(Test-Path -LiteralPath $sidecar)) { throw "No existing sidecar. Build without -ReuseBackend." }
    Write-Host "Reusing the existing backend sidecar."
} else {
    & (Join-Path $root "desktop\build-backend.ps1") -PythonPath $python
}

$ErrorActionPreference = "Continue"
& $python (Join-Path $root "desktop\generate-notices.py")
if ($LASTEXITCODE -ne 0) { throw "Generating distribution notices failed." }
$ErrorActionPreference = "Stop"

# Update signing is distinct from Windows Authenticode. Use a CI-provided
# signing identity or the owner's encrypted key kept outside the repository.
$previousKey = $env:TAURI_SIGNING_PRIVATE_KEY
$previousPassword = $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD
if (!$Unsigned -and !$env:TAURI_SIGNING_PRIVATE_KEY) {
    $signingDir = Join-Path $env:LOCALAPPDATA "ClarioBuildSigning"
    $keyPath = Join-Path $signingDir "updater.key"
    $passwordPath = Join-Path $signingDir "updater.password"
    if (!(Test-Path -LiteralPath $keyPath) -or !(Test-Path -LiteralPath $passwordPath)) {
        throw "The Clario update signing key is unavailable. Configure the release signing secret or build with -Unsigned for local testing."
    }
    $env:TAURI_SIGNING_PRIVATE_KEY = $keyPath
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [IO.File]::ReadAllText($passwordPath).Trim()
}

$tauriArgs = @("build", "--config", "tauri.bundle.conf.json")
if ($Unsigned) { $tauriArgs += @("--config", "tauri.unsigned.conf.json") }
$tauriArgs += @("--", "--locked")
Push-Location (Join-Path $root "desktop\tauri")
try {
    $ErrorActionPreference = "Continue"
    & (Join-Path $root "frontend\node_modules\.bin\tauri.cmd") @tauriArgs
    if ($LASTEXITCODE -ne 0) { throw "tauri build failed." }
} finally {
    $ErrorActionPreference = "Stop"
    Pop-Location
    $env:TAURI_SIGNING_PRIVATE_KEY = $previousKey
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = $previousPassword
}
$version = (Get-Content (Join-Path $root "desktop\tauri\tauri.conf.json") -Raw | ConvertFrom-Json).version
$releaseDir = if ($OutputDirectory) { $OutputDirectory } else { Join-Path $root "releases" }
New-Item -ItemType Directory -Force $releaseDir | Out-Null
if (!$OutputDirectory) {
    # releases/ only holds the newest build.
    Remove-Item -Path (Join-Path $releaseDir "Clario_*_x64-setup.exe*"), (Join-Path $releaseDir "latest.json") -Force -ErrorAction SilentlyContinue
}
$name = "Clario_${version}_x64-setup.exe"
$setup = Join-Path $root "desktop\tauri\target\release\bundle\nsis\$name"
Copy-Item -LiteralPath $setup -Destination $releaseDir -Force -ErrorAction Stop
$artifact = Join-Path $releaseDir $name
$hash = (Get-FileHash -LiteralPath $artifact -Algorithm SHA256).Hash.ToLower()
"$hash  $name" | Set-Content -LiteralPath "$artifact.sha256" -Encoding ascii
$signature = "$setup.sig"
$manifestPath = Join-Path $releaseDir "latest.json"
if (!$Unsigned) {
    if (!(Test-Path -LiteralPath $signature)) { throw "The updater signature was not generated." }
    Copy-Item -LiteralPath $signature -Destination "$artifact.sig" -Force
    $notes = Get-Content (Join-Path $root "CHANGELOG.md") -Raw
    $section = [regex]::Match($notes, "(?ms)^## \[" + [regex]::Escape($version) + "\].*?(?=^## \[|\z)")
    if ($section.Success) { $notes = $section.Value.Trim() }
    $platform = @{
        signature = (Get-Content -LiteralPath "$artifact.sig" -Raw).Trim()
        url = "https://github.com/zekuuu/clario/releases/download/v$version/$name"
    }
    $manifest = @{
        version = $version
        notes = $notes
        pub_date = [DateTime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ")
        platforms = @{
            "windows-x86_64" = $platform
            "windows-x86_64-nsis" = $platform
        }
    } | ConvertTo-Json -Depth 6
    [IO.File]::WriteAllText($manifestPath, $manifest, [Text.UTF8Encoding]::new($false))
} else {
    # Avoid retaining a stale signed manifest next to a newly built unsigned setup.
    foreach ($file in @("$artifact.sig", $manifestPath)) {
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force }
    }
}
Write-Host "Setup copied to $releaseDir"
