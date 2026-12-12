@echo off
chcp 65001 >nul
cd /d "%~dp0"
git pull --ff-only
call npm install --no-audit --no-fund --loglevel=error
call npm run scan
echo.
echo Apro il report: copialo e incollalo a Claude.
start notepad snapshot\REPORT.md
pause
