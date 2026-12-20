<#
  Signs one Windows file with Azure Artifact Signing (signtool + the Artifact Signing dlib).
  Tauri calls it once per file through bundle.windows.signCommand, which build-signed-windows.ps1
  sets only for the signed build, so plain `tauri build` stays unsigned and needs no Azure login.

  Usage:  powershell -File scripts/artifact-sign.ps1 <file>
          powershell -File scripts/artifact-sign.ps1 -Prepare   (fetch the dlib and check az login, sign nothing)
          powershell -File scripts/artifact-sign.ps1 -Verify <file>   (signtool verify /pa, timestamp required)

  Account details: src-tauri/signing/artifact-signing.json (dlib metadata, Azure CLI credential only).
  Auth: `az login` as an account with the Artifact Signing Certificate Profile Signer role.
#>
param(
  [Parameter(Position = 0)][string]$File,
  [switch]$Prepare,
  [switch]$Verify
)

$ErrorActionPreference = "Stop"

# 1.0.147+ moved the dlib to .NET 10; 1.0.146 runs on the .NET 8/9 runtimes already installed.
$DlibVersion = "1.0.146"
$TimestampUrl = "http://timestamp.acs.microsoft.com"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$Metadata = Join-Path $RepoRoot "src-tauri\signing\artifact-signing.json"
$DlibRoot = Join-Path $RepoRoot "src-tauri\target\artifact-signing\$DlibVersion"
$Dlib = Join-Path $DlibRoot "bin\x64\Azure.CodeSigning.Dlib.dll"

function Stop-Sign([string]$Message, [string]$Next) {
  Write-Host $Message -ForegroundColor Red
  Write-Host "Hint: $Message; $Next"
  exit 1
}

function Find-SignTool {
  $kits = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
  # The dlib does not support the 20348 SDK's signtool.
  $found = Get-ChildItem -LiteralPath $kits -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match '^10\.0\.\d+\.\d+$' -and $_.Name -notlike '10.0.20348.*' } |
    Sort-Object { [version]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName "x64\signtool.exe" } |
    Where-Object { Test-Path -LiteralPath $_ } |
    Select-Object -First 1
  if (-not $found) { Stop-Sign "No x64 signtool.exe in the Windows 10/11 SDK" "install the Windows SDK signing tools, then rerun npm run build:signed" }
  return $found
}

function Get-Dlib {
  if (Test-Path -LiteralPath $Dlib) { return }
  Write-Host "Fetching Microsoft.ArtifactSigning.Client $DlibVersion from nuget.org" -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path $DlibRoot | Out-Null
  $zip = Join-Path $DlibRoot "package.zip"
  Invoke-WebRequest -UseBasicParsing -OutFile $zip -Uri "https://www.nuget.org/api/v2/package/Microsoft.ArtifactSigning.Client/$DlibVersion"
  Expand-Archive -LiteralPath $zip -DestinationPath $DlibRoot -Force
  Remove-Item -LiteralPath $zip
  if (-not (Test-Path -LiteralPath $Dlib)) { Stop-Sign "The Artifact Signing package has no bin\x64 dlib" "delete $DlibRoot and rerun" }
}

function Test-AzLogin {
  # Shells opened before the az install lack it on PATH; the dlib's AzureCliCredential needs it there too.
  $azBin = Join-Path $env:ProgramFiles "Microsoft SDKs\Azure\CLI2\wbin"
  if (-not (Get-Command az -ErrorAction SilentlyContinue) -and (Test-Path -LiteralPath $azBin)) { $env:Path = "$azBin;$env:Path" }
  if (-not (Get-Command az -ErrorAction SilentlyContinue)) {
    Stop-Sign "Azure CLI (az) is not installed" "run winget install Microsoft.AzureCLI, open a new terminal, run az login, then rerun"
  }
  az account show --only-show-errors 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-Sign "Azure CLI is not logged in" "run az login, then rerun" }
}

if ($Verify) {
  if (-not $File -or -not (Test-Path -LiteralPath $File)) { Stop-Sign "No file to verify ($File)" "pass the path: powershell -File scripts/artifact-sign.ps1 -Verify <file>" }
  # /tw turns a missing timestamp into exit 2, so a signature that dies with the 3-day cert fails here.
  & (Find-SignTool) verify /pa /tw /v $File
  if ($LASTEXITCODE -ne 0) { Stop-Sign "$File has no valid timestamped Authenticode signature" "rebuild with npm run build:signed" }
  Write-Host "Hint: $File has a valid timestamped Authenticode signature; nothing to do"
  exit 0
}

Get-Dlib
Test-AzLogin
if ($Prepare) {
  Write-Host "Hint: Artifact Signing is ready (dlib $DlibVersion, az logged in); run npm run build:signed"
  exit 0
}
if (-not $File -or -not (Test-Path -LiteralPath $File)) {
  Stop-Sign "No file to sign was given or it does not exist ($File)" "pass the file path: powershell -File scripts/artifact-sign.ps1 <file>"
}

$signtool = Find-SignTool
& $signtool sign /v /fd SHA256 /tr $TimestampUrl /td SHA256 /dlib $Dlib /dmdf $Metadata $File
if ($LASTEXITCODE -ne 0) {
  Stop-Sign "signtool could not sign $File (exit $LASTEXITCODE)" "check az login and the Certificate Profile Signer role on Ruforge-signing-angel, then rerun npm run build:signed"
}
& $signtool verify /pa /tw $File | Out-Null
if ($LASTEXITCODE -ne 0) { Stop-Sign "signtool signed $File but verify /pa /tw rejects it" "run powershell -File scripts/artifact-sign.ps1 -Verify $File for details" }
Write-Host "Hint: Signed and verified $File; nothing else to do for this file"
