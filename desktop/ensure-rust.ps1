# Rustup installs Cargo and rustc here even when the current terminal has an old PATH.
if (!(Get-Command cargo.exe -CommandType Application -ErrorAction SilentlyContinue) -or
    !(Get-Command rustc.exe -CommandType Application -ErrorAction SilentlyContinue)) {
    $cargoHome = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { Join-Path $env:USERPROFILE ".cargo" }
    $cargoBin = Join-Path $cargoHome "bin"
    if ((Test-Path -LiteralPath (Join-Path $cargoBin "cargo.exe")) -and
        (Test-Path -LiteralPath (Join-Path $cargoBin "rustc.exe"))) {
        $env:Path = "$cargoBin;$env:Path"
    }
}

if (!(Get-Command cargo.exe -CommandType Application -ErrorAction SilentlyContinue) -or
    !(Get-Command rustc.exe -CommandType Application -ErrorAction SilentlyContinue)) {
    throw "Cargo and rustc are required. Install Rust with rustup and reopen your terminal."
}
