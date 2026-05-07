@echo off
setlocal

cd /d "%~dp0"

set "PORT=3000"
set "HOST=0.0.0.0"
if "%~1"=="" (
  set "STORAGE_ROOT=%~dp0storage"
) else (
  set "STORAGE_ROOT=%~1"
)

echo [File Server] Working Dir: %cd%
echo [File Server] Storage Root: %STORAGE_ROOT%
echo [File Server] Host: %HOST%
echo [File Server] Port: %PORT%

if not exist "node_modules" (
  echo [File Server] Installing dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo [File Server] npm install failed.
    pause
    exit /b 1
  )
)

start "" "http://localhost:%PORT%"
node server.js --host "%HOST%" --storage "%STORAGE_ROOT%"
