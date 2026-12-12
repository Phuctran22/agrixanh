@echo off
setlocal
title AgriXanh Backend (FastAPI)
echo ==============================================
echo   AgriXanh Backend API Server (Port 8000)
echo ==============================================
cd /d "%~dp0backend" || exit /b 1
set "PYTHON_CMD=py -3.12"
if exist "venv\Scripts\python.exe" set PYTHON_CMD="venv\Scripts\python.exe"
if exist ".venv\Scripts\python.exe" set PYTHON_CMD=".venv\Scripts\python.exe"
%PYTHON_CMD% -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
set "RUN_EXIT=%errorlevel%"
pause
exit /b %RUN_EXIT%
