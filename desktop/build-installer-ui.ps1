$ErrorActionPreference = "Stop"
$source = Join-Path $PSScriptRoot "tauri\nsis\skin.cpp"
$resource = Join-Path $PSScriptRoot "tauri\nsis\skin.rc"
$resourceDirectory = Split-Path -Parent $resource
$output = Join-Path $PSScriptRoot "tauri\target\nsis-ui"
$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
if (!(Test-Path -LiteralPath $vswhere)) { throw "Visual Studio C++ build tools are required for the Clario installer UI." }
$visualStudio = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$visualStudio) { throw "Visual Studio C++ x86/x64 build tools were not found." }
$developerCommand = Join-Path $visualStudio "Common7\Tools\VsDevCmd.bat"
New-Item -ItemType Directory -Force -Path $output | Out-Null

# NSIS uses an x86 Unicode runtime even for a 64-bit application bundle.
Push-Location $output
$previousPath = $env:Path
try {
    $env:Path = "$(Split-Path -Parent $vswhere);$env:Path"
    $compile = 'call "{0}" -arch=x86 -host_arch=x64 >nul && rc.exe /nologo /I "{1}" /fo skin.res "{2}" && cl.exe /nologo /LD /MT /O2 /W4 /EHsc /DNOMINMAX /DUNICODE /D_UNICODE "{3}" skin.res /link /OUT:ClarioSkin.dll /EXPORT:Apply user32.lib gdi32.lib comctl32.lib uxtheme.lib dwmapi.lib' -f $developerCommand, $resourceDirectory, $resource, $source
    $ErrorActionPreference = "Continue"
    & $env:ComSpec /d /c $compile
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath "ClarioSkin.dll")) { throw "Compiling the installer interface failed." }
} finally {
    $env:Path = $previousPath
    $ErrorActionPreference = "Stop"
    Pop-Location
}
