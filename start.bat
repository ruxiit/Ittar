@echo off
setlocal
chcp 65001 >nul
title Ittar (إطار) - UBMA PUI R2 Pedagogie
cd /d "%~dp0"

echo ==================================================
echo   Ittar - UBMA PUI Module R2 Pedagogie
echo ==================================================
echo   Frontend : http://localhost:3000
echo   Portal   : http://localhost:3000/portal
echo   Backend  : http://localhost:5000
echo   Swagger  : http://localhost:5000/api-docs
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm is not installed or not in PATH.
  pause
  exit /b 1
)

if not exist "backend\node_modules" (
  echo [Setup] Installing backend dependencies...
  call npm --prefix backend install
  if errorlevel 1 (
    echo [ERROR] Failed to install backend dependencies.
    pause
    exit /b 1
  )
)

if not exist "frontend\node_modules" (
  echo [Setup] Installing frontend dependencies...
  call npm --prefix frontend install
  if errorlevel 1 (
    echo [ERROR] Failed to install frontend dependencies.
    pause
    exit /b 1
  )
)

echo [Start] Launching Backend + Frontend...
start "" cmd /c "timeout /t 4 /nobreak >nul && start http://localhost:3000"

call npm run dev
if errorlevel 1 (
  echo.
  echo [ERROR] Application exited unexpectedly.
  pause
  exit /b 1
)

endlocal
