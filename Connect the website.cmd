@echo off
rem Double-click this on Windows once, to let the town talk to the online player website.
title Chatlings
cd /d "%~dp0"

if not exist package.json (
  echo Please unzip the whole folder first, then open this file from the unzipped folder.
  goto end
)

where node >nul 2>nul
if errorlevel 1 (
  echo The town needs Node.js, which is free. Its download page is opening now.
  echo Install it, then double-click this file again.
  start "" https://nodejs.org/en/download
  goto end
)

echo Getting ready.
call npm install --no-fund --no-audit
if errorlevel 1 goto end
call npm run -s connect:website

:end
echo.
pause
