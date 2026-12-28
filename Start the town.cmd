@echo off
rem Double-click this on Windows to start the town, the stream page and the player website.
title Twitch Plays Life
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

echo Getting ready. The first time takes a few minutes.
call npm install --no-fund --no-audit
if errorlevel 1 goto end
call npm start

:end
echo.
pause
