@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (echo Install Python 3 first.& pause & exit /b 1)
where npm >nul 2>nul
if errorlevel 1 (echo Hay cai Node.js 22 tro len.& pause & exit /b 1)
if not exist node_modules call npm ci || exit /b 1
call npm run build || exit /b 1
echo Mo http://127.0.0.1:8765
py -3 -m http.server 8765 --bind 127.0.0.1 --directory public
pause
