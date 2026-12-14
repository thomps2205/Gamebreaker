@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or later to run the desktop studio.
  pause
  exit /b 1
)
node.exe port\tools\modkit\server.js
if errorlevel 1 pause
