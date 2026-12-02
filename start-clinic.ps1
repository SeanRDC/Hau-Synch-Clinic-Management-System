# Starts HAU-Sync on the clinic's server computer: one address for the whole app, reachable
# by the stations on the clinic network. Run it from anywhere; double-click start-clinic.bat.
#
#   .\start-clinic.ps1            start the system
#   .\start-clinic.ps1 -Rebuild   rebuild the screens even if they look current (an update
#                                 that changes them is rebuilt without it)
#   .\start-clinic.ps1 -Port 80   use another port

param(
    [int]$Port = 8000,
    [switch]$Rebuild
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$python = Join-Path $backend '.venv\Scripts\python.exe'

function Stop-WithHelp([string]$message) {
    Write-Host ''
    Write-Host "HAU-Sync could not start: $message" -ForegroundColor Red
    Write-Host 'The first-time setup is in backend\BACKEND-README.md, under "Running at the clinic".'
    exit 1
}

# 1. The backend's own Python and packages, installed again whenever an update changes the list.
if (-not (Test-Path $python)) {
    if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
        Stop-WithHelp 'Python is not installed on this computer.'
    }
    Write-Host 'Setting up the backend (first run only)...'
    python -m venv (Join-Path $backend '.venv')
}
$requirements = Join-Path $backend 'requirements.txt'
$installed = Join-Path $backend '.venv\requirements.installed'
$wanted = (Get-FileHash $requirements).Hash
if (-not (Test-Path $installed) -or (Get-Content $installed -Raw).Trim() -ne $wanted) {
    Write-Host 'Installing the backend packages...'
    & $python -m pip install --quiet --disable-pip-version-check -r $requirements
    if ($LASTEXITCODE -ne 0) { Stop-WithHelp 'the backend packages could not be installed.' }
    Set-Content -Path $installed -Value $wanted
}

# 2. The settings file holds the secret key, so it is never created with placeholder values.
if (-not (Test-Path (Join-Path $backend '.env'))) {
    Stop-WithHelp 'backend\.env is missing. Copy backend\.env.example to backend\.env, set SECRET_KEY and DEBUG=False.'
}

# 3. The screens, built into frontend\dist and served by the backend. A fingerprint of the
#    files they are built from is kept beside them, so an update rebuilds them by itself.
#    File contents are compared, not dates, which copying or unzipping an update can keep.
function Get-SourceFingerprint {
    $files = @('index.html', 'package.json', 'package-lock.json', 'vite.config.ts', 'components.json') +
        @(Get-ChildItem $frontend -Filter 'tsconfig*.json' | ForEach-Object { $_.Name })
    $files = @($files | ForEach-Object { Join-Path $frontend $_ } | Where-Object { Test-Path $_ })
    foreach ($folder in 'src', 'public') {
        $path = Join-Path $frontend $folder
        if (Test-Path $path) { $files += @(Get-ChildItem $path -Recurse -File | ForEach-Object { $_.FullName }) }
    }
    $lines = $files | Sort-Object | ForEach-Object {
        $_.Substring($frontend.Length) + ' ' + (Get-FileHash $_ -Algorithm SHA256).Hash
    }
    $bytes = [Text.Encoding]::UTF8.GetBytes(($lines -join "`n"))
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($bytes)) -replace '-', '' }
    finally { $sha.Dispose() }
}

$index = Join-Path $frontend 'dist\index.html'
$builtFrom = Join-Path $frontend 'dist\.source-fingerprint'
$sources = Get-SourceFingerprint
$isCurrent = (Test-Path $index) -and (Test-Path $builtFrom) -and
    ((Get-Content $builtFrom -Raw).Trim() -eq $sources)

if ($Rebuild -or -not $isCurrent) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        if (-not (Test-Path $index)) {
            Stop-WithHelp 'the screens are not built yet and Node.js is not installed to build them.'
        }
        Write-Host 'The screens may be out of date, but Node.js is not installed to rebuild them.' -ForegroundColor Yellow
        Write-Host 'Starting with the screens already built.' -ForegroundColor Yellow
    }
    else {
        Write-Host $(if (Test-Path $index) { 'The screens changed since the last build. Rebuilding them...' } else { 'Building the screens...' })
        Push-Location $frontend
        try {
            # The packages the screens are built with, installed again whenever the list changes.
            $lock = Join-Path $frontend 'package-lock.json'
            $installedLock = Join-Path $frontend 'node_modules\.installed-lock'
            $wantedLock = if (Test-Path $lock) { (Get-FileHash $lock).Hash } else { '' }
            if (-not (Test-Path $installedLock) -or (Get-Content $installedLock -Raw).Trim() -ne $wantedLock) {
                npm install --no-audit --no-fund
                if ($LASTEXITCODE -ne 0) { Stop-WithHelp 'the packages for the screens could not be installed.' }
                Set-Content -Path $installedLock -Value $wantedLock
            }
            npm run build
            if ($LASTEXITCODE -ne 0) { Stop-WithHelp 'the screens could not be built.' }
            Set-Content -Path $builtFrom -Value $sources
        }
        finally { Pop-Location }
    }
}

Set-Location $backend

# 4. Bring the database up to date. On a new computer this creates the tables.
& $python -m alembic upgrade head
if ($LASTEXITCODE -ne 0) { Stop-WithHelp 'the database could not be prepared.' }

# 5. Say where the stations should point their browsers, then run until the window is closed.
$addresses = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
        ForEach-Object { $_.IPAddress })
$suffix = if ($Port -eq 80) { '' } else { ":$Port" }

Write-Host ''
Write-Host 'HAU-Sync is starting.' -ForegroundColor Green
Write-Host "  On this computer:   http://localhost$suffix"
foreach ($address in $addresses) {
    Write-Host "  From the stations:  http://$address$suffix"
}
Write-Host ''
Write-Host 'Keep this window open while the clinic is using the system. Close it to stop.'
Write-Host ''

& $python -m uvicorn main:app --host 0.0.0.0 --port $Port
