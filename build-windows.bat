@echo off
setlocal
title PulseLab DAW - Windows EXE Builder

echo ============================================
echo   PulseLab DAW - Windows PC EXE Builder
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed.
  echo Please install Node.js LTS from https://nodejs.org/ and run this script again.
  pause
  exit /b 1
)

echo [1/3] Installing app dependencies...
call npm install --no-audit --no-fund --legacy-peer-deps
if errorlevel 1 (
  echo [ERROR] Failed to install dependencies.
  pause
  exit /b 1
)

echo.
echo [2/3] Installing Electron and electron-builder...
call npm install -D --no-audit --no-fund --legacy-peer-deps electron electron-builder
if errorlevel 1 (
  echo [ERROR] Failed to install Electron tools.
  pause
  exit /b 1
)

echo.
echo [3/3] Building Windows installer and portable EXE...
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run build:win
if errorlevel 1 (
  echo [ERROR] Windows build failed.
  pause
  exit /b 1
)

echo.
echo Done! Opening the release folder with your .exe files...
if exist release explorer release
pause
