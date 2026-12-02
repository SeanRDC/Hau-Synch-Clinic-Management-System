@echo off
rem Double-click to replace the demo data with a fresh demo for today. Refuses on real data.
setlocal
set "BACKEND=%~dp0backend"
set "PYTHON=%BACKEND%\.venv\Scripts\python.exe"

if not exist "%PYTHON%" (
    echo HAU-Sync is not set up on this computer yet. Run start-clinic.bat once first.
    pause
    exit /b 1
)

echo This replaces the DEMO data with a fresh demo dated today.
echo The old demo is backed up first. It refuses if the database has real accounts.
echo.
echo Close the HAU-Sync window first if it is running.
echo.
choice /C YN /M "Replace the demo data now"
if errorlevel 2 (
    echo Nothing was changed.
    pause
    exit /b 0
)

pushd "%BACKEND%"
"%PYTHON%" -m alembic upgrade head
if errorlevel 1 goto failed
"%PYTHON%" -m scripts.seed_demo --reset
if errorlevel 1 goto failed
popd
echo.
echo Done. Start the system with start-clinic.bat.
pause
exit /b 0

:failed
popd
echo.
echo The demo data was not replaced. See the message above.
pause
exit /b 1
