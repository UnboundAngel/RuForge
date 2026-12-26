# Optimized RuForge development entry point.
# Runs the Companion asset watcher alongside `tauri dev` and tears both trees down on exit.

[CmdletBinding()]
param(
    [switch]$NoCompanion,
    # Kept so `npm run dev:app:debug` still starts the app. This window never opens CDP: the debug
    # binary strips the port unless it runs as the hidden agent copy (scripts/dev/agent-app.mjs).
    [switch]$Cdp
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$repoRoot = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $env:TEMP 'ruforge-dev-app-companion.pid'
$companionMarker = 'companion-web.config.ts'

function Resolve-Npm {
    $cmd = Get-Command 'npm.cmd' -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return 'npm.cmd'
}

function Stop-Tree {
    param([int]$ProcessId, [string]$Label)

    if ($ProcessId -le 0) { return }
    if (-not (Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)) { return }
    Write-Host "[dev:app] stopping $Label (pid $ProcessId)" -ForegroundColor DarkGray
    # A child can exit with its parent's tree first; PowerShell 5.1 turns taskkill's stderr into a fatal error.
    try { & taskkill.exe /PID $ProcessId /T /F *> $null } catch {}
}

function Stop-CompanionStragglers {
    $stray = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and $_.CommandLine -like "*$companionMarker*" }

    foreach ($proc in $stray) {
        Stop-Tree -ProcessId $proc.ProcessId -Label 'stray companion watcher'
    }
}

function Clear-PreviousRun {
    if (Test-Path $pidFile) {
        $previous = 0
        $raw = (Get-Content $pidFile -Raw -ErrorAction SilentlyContinue)
        if ($raw -and [int]::TryParse($raw.Trim(), [ref]$previous)) {
            Stop-Tree -ProcessId $previous -Label 'companion watcher left by a previous run'
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
    Stop-CompanionStragglers
}

# Cargo never deletes caches for old feature or profile combinations, so prune them before each run.
function Invoke-StaleCachePrune {
    $env:RUFORGE_HINT_NESTED = '1'
    try {
        $log = & (Join-Path $PSScriptRoot 'dev-clean-safe.ps1') -StaleIncremental -Apply *>&1 | Out-String
        if ($log -match 'Cleanup complete' -and $log -match 'reclaimable now:\s+([\d.,]+ [KMG]B)') {
            Write-Host "[dev:app] pruned $($Matches[1]) of stale Rust caches" -ForegroundColor DarkGray
        }
    }
    catch {
        Write-Host "[dev:app] skipped stale cache prune: $($_.Exception.Message)" -ForegroundColor DarkGray
    }
    finally {
        Remove-Item Env:RUFORGE_HINT_NESTED -ErrorAction SilentlyContinue
    }
}

$npm = Resolve-Npm
$companion = $null
$tauri = $null
$exitCode = 0
$failure = $null

Push-Location $repoRoot
try {
    Clear-PreviousRun
    Invoke-StaleCachePrune

    if ($Cdp) {
        Write-Host '[dev:app] CDP stays closed on this window; agents shoot the hidden agent app (node scripts/dev/agent-app.mjs start) and read this window with node scripts/dev/dev-logs.mjs' -ForegroundColor Cyan
    }

    if (-not $NoCompanion) {
        Write-Host '[dev:app] starting companion watcher (vite build --watch)' -ForegroundColor Cyan
        $companion = Start-Process -FilePath $npm -ArgumentList 'run', 'companion:dev' `
            -WorkingDirectory $repoRoot -NoNewWindow -PassThru
        Set-Content -Path $pidFile -Value $companion.Id -Encoding ASCII
        # The watcher empties companion-web before its first build, and build.rs panics if
        # cargo checks during that gap, so tauri starts only once the first build has landed.
        $companionIndex = Join-Path $repoRoot 'src-tauri/companion-web/index.html'
        $watchStart = Get-Date
        $deadline = $watchStart.AddSeconds(90)
        while ((Get-Date) -lt $deadline -and -not $companion.HasExited) {
            $index = Get-Item $companionIndex -ErrorAction SilentlyContinue
            if ($index -and $index.LastWriteTime -ge $watchStart) { break }
            Start-Sleep -Milliseconds 250
        }
    }

    Write-Host '[dev:app] starting tauri dev' -ForegroundColor Cyan
    $tauri = Start-Process -FilePath $npm -ArgumentList 'run', 'tauri', 'dev', '--', '--config', 'src-tauri/tauri.dev.conf.json' `
        -WorkingDirectory $repoRoot -NoNewWindow -PassThru

    while (-not $tauri.HasExited) {
        Start-Sleep -Milliseconds 250
    }
    $exitCode = $tauri.ExitCode
}
catch {
    # Caught so the closing hint can still be the last line after shutdown.
    $failure = $_
    Write-Host ($_ | Out-String) -ForegroundColor Red
    $exitCode = 1
}
finally {
    if ($tauri) { Stop-Tree -ProcessId $tauri.Id -Label 'tauri dev' }
    if ($companion) { Stop-Tree -ProcessId $companion.Id -Label 'companion watcher' }
    Stop-CompanionStragglers
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    Pop-Location
    Write-Host '[dev:app] shutdown complete' -ForegroundColor DarkGray
}

if ($failure) {
    Write-Host "Hint: dev:app stopped on an error before tauri dev ran to its end ($($failure.Exception.Message)); every process it started is stopped, so fix that and rerun npm run dev:app."
}
elseif ($exitCode -eq 0) {
    Write-Host 'Hint: tauri dev exited normally and every dev:app process is stopped; rerun npm run dev:app to start again (screenshots come from node scripts/dev/agent-app.mjs start).'
}
else {
    Write-Host "Hint: tauri dev exited with code $exitCode, usually a Rust or Vite build error shown above; fix it and rerun npm run dev:app."
}
exit $exitCode
