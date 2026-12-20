# Recovery for the ReFS Dev Drive incremental finalization bug (rust-lang/rust#151181).
# Use when healthy Rust leaf rebuilds jump from roughly 9 seconds to roughly 28 seconds
# because the incremental session directory stopped finalizing. Runs exactly one
# non-incremental build so rustc can start a fresh session that finalizes.
#
# CARGO_INCREMENTAL is set for this process only. Nothing is persisted and nothing is cleaned.

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$repoRoot = Split-Path -Parent $PSScriptRoot
$manifest = Join-Path $repoRoot 'src-tauri\Cargo.toml'

Write-Host 'Running one non-incremental cargo build to reset the incremental session.' -ForegroundColor Cyan
Write-Host 'Incremental compilation stays enabled for every other build.' -ForegroundColor DarkGray

$code = 1
$env:CARGO_INCREMENTAL = '0'
$failure = $null
try {
    & cargo build --manifest-path $manifest
    $code = $LASTEXITCODE
}
catch {
    # Caught so the closing hint can still be the last line.
    $failure = $_
    Write-Host ($_ | Out-String) -ForegroundColor Red
}
finally {
    Remove-Item Env:CARGO_INCREMENTAL -ErrorAction SilentlyContinue
}

if ($code -eq 0) {
    Write-Host 'Done. The next normal build creates a fresh incremental session.' -ForegroundColor Green
    Write-Host 'Hint: The one non-incremental build passed; build as usual now, and rerun npm run dev:rust-recover only if leaf rebuilds slow to about 28 seconds again.'
}
elseif ($failure) {
    Write-Host "Hint: cargo could not run ($($failure.Exception.Message)); make sure the Rust toolchain is on PATH, then rerun npm run dev:rust-recover."
}
else {
    Write-Host "Hint: The non-incremental cargo build failed with code $code (errors above); fix the build error, then rerun npm run dev:rust-recover."
}

exit $code
