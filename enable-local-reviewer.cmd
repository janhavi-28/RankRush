@echo off
setlocal
cd /d "%~dp0"
echo For the local demo, sign in once as reviewer@example.org before this step.
if exist ".env" (
  echo With custom settings, grant the reviewer role manually as described in README.md.
  pause
  exit /b 1
)
if defined DATABASE_URL exit /b 1
if defined SUPABASE_URL exit /b 1
".venv\Scripts\python.exe" -m backend.storage reviewer@example.org
pause
