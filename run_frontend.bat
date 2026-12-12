@echo off
setlocal
title AgriXanh Frontend (Vite)
echo ==============================================
echo   AgriXanh Frontend Dev Server (Port 5173)
echo ==============================================
cd /d "%~dp0frontend" || exit /b 1
where npm.cmd >nul 2>&1
if errorlevel 1 (
    node "node_modules\vite\bin\vite.js" --host 127.0.0.1 --strictPort
) else (
    call npm run dev -- --host 127.0.0.1 --strictPort
)
set "RUN_EXIT=%errorlevel%"
pause
exit /b %RUN_EXIT%
