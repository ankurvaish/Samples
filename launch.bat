@echo off
REM Windows: double-click this file to launch the app.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install the LTS from https://nodejs.org, then double-click again.
  pause
  exit /b 1
)
node scripts\launch.mjs
pause
