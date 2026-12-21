@echo off
setlocal
cd /d "%~dp0"
if not exist "frontend\out\index.html" (
  echo Frontend missing. See README.md for the frontend build instructions.
  goto failed
)
if exist ".venv\Scripts\python.exe" goto dependencies
where py >nul 2>&1
if errorlevel 1 (
  python -m venv .venv
) else (
  py -3 -m venv .venv
)
if errorlevel 1 goto failed
:dependencies
if not exist ".venv\rankrush-ready" (
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto failed
  echo ready>".venv\rankrush-ready"
)
echo.
echo Open http://127.0.0.1:8000 in your browser after startup.
echo Local login codes appear here. Leave this window open.
echo Press Ctrl+C to stop.
".venv\Scripts\python.exe" -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup failed. Check the error above and see README.md.
pause
exit /b 1
