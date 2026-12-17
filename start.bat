@echo off
start "easyjob AI Resume Builder Backend" cmd /k "cd /d %~dp0backend && npm run dev"
timeout /t 2 >nul
start "easyjob AI Resume Builder Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"
