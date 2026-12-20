<#!
  Local signed Windows build (NSIS + MSI + .sig) - does NOT push to GitHub.

  Usage:
    From repo root:  npm run build:signed
    Or double-click:  Build-signed-windows.bat

  Keys:  %USERPROFILE%\.tauri\ruforge.key  (+ optional .tauri\ruforge.key.pub for your own checks)

  Password (first match wins):
    1) Environment variable TAURI_SIGNING_PRIVATE_KEY_PASSWORD (current session)
    2) One-line file repo\.tauri-signing-password  (gitignored - create locally if you want zero prompts)
    3) Secure prompt in the console

  Optional:  -NoPause    (skip "Press Enter" at end, e.g. for other scripts)
             -NoGames    (strip Games mode; every release installer since 0.10.0 ships with it)
#>
param(
  [switch]$NoPause,
  [switch]$NoGames
)

$ErrorActionPreference = "Stop"

# Agents read the last line, so the missing-key errors and any other stop still end on a hint.
trap {
  Write-Host ($_ | Out-String) -ForegroundColor Red
  Write-Host "Hint: The signed build stopped before bundling ($($_.Exception.Message)); nothing was built or signed. Signing runs only on Angel's machine, so hand this to Angel if the key is missing."
  exit 1
}

$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

$keyPath = Join-Path $env:USERPROFILE ".tauri\ruforge.key"
if (-not (Test-Path -LiteralPath $keyPath)) {
  Write-Error "Missing private key: $keyPath`nGenerate or copy your Tauri signing key there, then retry."
}

# Authenticode (Azure Artifact Signing) is checked before the password prompt so a missing az login fails fast.
$signScript = Join-Path $PSScriptRoot "artifact-sign.ps1"
& powershell -NoProfile -ExecutionPolicy Bypass -File $signScript -Prepare
if ($LASTEXITCODE -ne 0) { Write-Error "Artifact Signing is not ready (see the hint above)." }
$signConfDir = Join-Path $RepoRoot "src-tauri\target\artifact-signing"
New-Item -ItemType Directory -Force -Path $signConfDir | Out-Null
$signConf = Join-Path $signConfDir "tauri.signing.conf.json"
$signConfJson = @{ bundle = @{ windows = @{ signCommand = @{
  cmd  = "powershell"
  args = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $signScript, "%1")
} } } } | ConvertTo-Json -Depth 6
# Windows PowerShell's UTF8 encoding writes a BOM, which the Tauri CLI's JSON parser rejects.
[IO.File]::WriteAllText($signConf, $signConfJson, (New-Object Text.UTF8Encoding $false))

Write-Host "Loading signing key from $keyPath" -ForegroundColor Cyan
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content -LiteralPath $keyPath -Raw
if ([string]::IsNullOrWhiteSpace($env:TAURI_SIGNING_PRIVATE_KEY)) {
  Write-Error "Private key file is empty."
}

$passFile = Join-Path $RepoRoot ".tauri-signing-password"
if (-not [string]::IsNullOrEmpty($env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD)) {
  Write-Host "Using TAURI_SIGNING_PRIVATE_KEY_PASSWORD from environment." -ForegroundColor DarkGray
}
elseif (Test-Path -LiteralPath $passFile) {
  $fromFile = (Get-Content -LiteralPath $passFile -Raw).Trim()
  if ([string]::IsNullOrEmpty($fromFile)) {
    Remove-Item Env:\TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
    Write-Host "Password file is empty - assuming key has no password." -ForegroundColor DarkGray
  }
  else {
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = $fromFile
    Write-Host "Using password from .tauri-signing-password (repo root)." -ForegroundColor DarkGray
  }
}
else {
  Write-Host "If your key has no password, press Enter at the prompt." -ForegroundColor Yellow
  $sec = Read-Host "Signing key password" -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  try {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    if ([string]::IsNullOrEmpty($plain)) {
      Remove-Item Env:\TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
    }
    else {
      $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = $plain
    }
  }
  finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) | Out-Null
  }
}

if ($NoGames) {
  $env:RUFORGE_PUBLIC_BUILD = "1"
  Write-Host "Games stripped (-NoGames). Do not ship this as a release installer." -ForegroundColor Yellow
}
else {
  Remove-Item Env:RUFORGE_PUBLIC_BUILD -ErrorAction SilentlyContinue
  Write-Host "Games included. This is the release installer." -ForegroundColor Cyan
}

Write-Host "`nRunning npm run tauri build (frontend + signed bundles, Authenticode via Artifact Signing)...`n" -ForegroundColor Cyan
npm run tauri build -- --config $signConf
if ($LASTEXITCODE -ne 0) {
  $buildCode = $LASTEXITCODE
  Write-Host "`nBuild failed (exit $buildCode)." -ForegroundColor Red
  Write-Host "Hint: npm run tauri build failed with code $buildCode (errors above), so no signed installer was made; fix the build error, check it with npm run dev:app, then rerun npm run build:signed."
  if (-not $NoPause) { Read-Host "Press Enter to exit" | Out-Null }
  exit $buildCode
}

$bundleRoot = Join-Path $RepoRoot "src-tauri\target\release\bundle"
$pkgJson = Join-Path $RepoRoot "package.json"
$appVersion = $null
if (Test-Path -LiteralPath $pkgJson) {
  try {
    $pkg = Get-Content -LiteralPath $pkgJson -Raw | ConvertFrom-Json
    if ($pkg.version) { $appVersion = [string]$pkg.version }
  }
  catch { }
}
if ($appVersion) {
  # Not target\release\ruforge.exe: Tauri restores the unpatched, unsigned exe there after bundling.
  # The copy inside the installer was verified by artifact-sign.ps1 when Tauri signed it.
  $signedFiles = @(
    (Join-Path $bundleRoot "nsis\RuForge_${appVersion}_x64-setup.exe")
  )
  foreach ($f in $signedFiles) {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $signScript -Verify $f | Out-Null
    if ($LASTEXITCODE -ne 0) {
      Write-Host "Hint: $f is not Authenticode-signed with a timestamp; do not ship it, rerun npm run build:signed after checking az login."
      if (-not $NoPause) { Read-Host "Press Enter to exit" | Out-Null }
      exit 1
    }
    Write-Host "Authenticode OK: $f" -ForegroundColor Green
  }
}

Write-Host "`nDone. Artifacts for this build (upload matching files to the GitHub Release, then update updater.json on main):" -ForegroundColor Green
if ($appVersion) {
  $verPat = "RuForge_$([regex]::Escape($appVersion))"
  Get-ChildItem -LiteralPath (Join-Path $bundleRoot "nsis") -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match $verPat } |
    Sort-Object Name |
    ForEach-Object { Write-Host "  $($_.FullName)" }
  Get-ChildItem -LiteralPath (Join-Path $bundleRoot "msi") -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match $verPat } |
    Sort-Object Name |
    ForEach-Object { Write-Host "  $($_.FullName)" }
}
else {
  Write-Host "  (Could not read version from package.json; listing all files under bundle.)" -ForegroundColor Yellow
  Get-ChildItem -LiteralPath (Join-Path $bundleRoot "nsis") -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object { Write-Host "  $($_.FullName)" }
  Get-ChildItem -LiteralPath (Join-Path $bundleRoot "msi") -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object { Write-Host "  $($_.FullName)" }
}
Write-Host "`nNext: paste .sig contents into updater.json if needed, commit, and keep installers out of git." -ForegroundColor DarkGray
$gamesNote = if ($NoGames) { ' This build has Games stripped, so it is not a release installer.' } else { '' }
Write-Host "Hint: The signed build passed and the installers are listed above.$gamesNote Next, upload them to the GitHub Release and put the .sig contents into updater.json, following the release skill."

if (-not $NoPause) {
  Read-Host "`nPress Enter to close" | Out-Null
}
