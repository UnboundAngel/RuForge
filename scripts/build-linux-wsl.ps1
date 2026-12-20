<#!
  Linux beta build from Windows: runs scripts/build-linux.sh inside WSL2 Ubuntu 22.04 (glibc 2.35
  baseline). Artifacts land in dist-linux\ in the repo. Does NOT push or upload anything.

  Usage (repo root):
    powershell -File scripts\build-linux-wsl.ps1            unsigned (beta testing)
    powershell -File scripts\build-linux-wsl.ps1 -Signed    signed (release, Angel only)

  Signed mode reads %USERPROFILE%\.tauri\ruforge.key (same key as the Windows build) and takes the
  password the same way as build-signed-windows.ps1: TAURI_SIGNING_PRIVATE_KEY_PASSWORD in the
  environment, then .tauri-signing-password in the repo root, then a secure prompt.
#>
param(
  [switch]$Signed,
  [string]$Distro = "Ubuntu-22.04"
)

$ErrorActionPreference = "Stop"

trap {
  Write-Host ($_ | Out-String) -ForegroundColor Red
  Write-Host "Hint: The Linux build wrapper stopped ($($_.Exception.Message)); fix that and rerun scripts\build-linux-wsl.ps1. Signing runs only on Angel's machine."
  exit 1
}

$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

if (-not ((wsl -l -q) -replace "`0", "" | Where-Object { $_.Trim() -eq $Distro })) {
  throw "WSL distro $Distro is not installed (wsl --install -d $Distro)"
}

$repoWsl = (wsl -d $Distro -u root wslpath -a ($RepoRoot -replace "\\", "/")).Trim()
$flags = @()
$wslEnv = @()

if ($Signed) {
  $keyPath = Join-Path $env:USERPROFILE ".tauri\ruforge.key"
  if (-not (Test-Path -LiteralPath $keyPath)) {
    throw "Missing private key: $keyPath"
  }
  $env:TAURI_SIGNING_PRIVATE_KEY_PATH = (wsl -d $Distro -u root wslpath -a ($keyPath -replace "\\", "/")).Trim()
  $wslEnv += "TAURI_SIGNING_PRIVATE_KEY_PATH"

  $passFile = Join-Path $RepoRoot ".tauri-signing-password"
  if (-not [string]::IsNullOrEmpty($env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD)) {
    Write-Host "Using TAURI_SIGNING_PRIVATE_KEY_PASSWORD from environment." -ForegroundColor DarkGray
  }
  elseif (Test-Path -LiteralPath $passFile) {
    $fromFile = (Get-Content -LiteralPath $passFile -Raw).Trim()
    if (-not [string]::IsNullOrEmpty($fromFile)) { $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = $fromFile }
  }
  else {
    Write-Host "If your key has no password, press Enter at the prompt." -ForegroundColor Yellow
    $sec = Read-Host "Signing key password" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
    try {
      $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
      if (-not [string]::IsNullOrEmpty($plain)) { $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = $plain }
    }
    finally {
      [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) | Out-Null
    }
  }
  # The password crosses into WSL as an environment variable, never as an argument.
  if ($env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) { $wslEnv += "TAURI_SIGNING_PRIVATE_KEY_PASSWORD" }
  $flags += "--signed"
}

$env:WSLENV = (@($env:WSLENV) + $wslEnv | Where-Object { $_ }) -join ":"

Write-Host "Building in $Distro from $repoWsl ($(if ($Signed) { 'signed' } else { 'unsigned' }))" -ForegroundColor Cyan
wsl -d $Distro -u root bash "$repoWsl/scripts/build-linux.sh" @flags
$code = $LASTEXITCODE
if ($code -ne 0) {
  Write-Host "Hint: The Linux build failed with code $code (errors above); fix the build error and rerun scripts\build-linux-wsl.ps1."
  exit $code
}
Write-Host "Hint: The Linux build passed and the files are in $(Join-Path $RepoRoot 'dist-linux'); for a release, next run node scripts/linux-updater-entry.mjs after a -Signed build."
