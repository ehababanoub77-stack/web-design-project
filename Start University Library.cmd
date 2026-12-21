@echo off
title University Library
cd /d "%~dp0backend"
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing 'http://localhost:3000' -TimeoutSec 3; if ($r.Content -match 'University Library') { exit 0 }; exit 1 } catch { exit 1 }"
if not errorlevel 1 (
  start "" "http://localhost:3000"
  exit /b
)
echo University Library
echo Open http://localhost:3000 in your browser.
echo Keep this window open while using the project.
echo.
if exist "C:\Program Files\nodejs\node.exe" (
  "C:\Program Files\nodejs\node.exe" index.js
) else (
  node index.js
)
echo.
echo The server has stopped. Check the message above.
pause
