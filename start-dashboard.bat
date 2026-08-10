@echo off
cd /d "%~dp0"
echo Starting PayFlow Dashboard (API + Web)...
call npm install
call npm run dev
pause
