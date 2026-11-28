@echo off
setlocal
cd /d "%~dp0"
where cloudflared >nul 2>nul
if errorlevel 1 (echo Run: winget install --id Cloudflare.cloudflared --exact & pause & exit /b 1)
where py >nul 2>nul
if errorlevel 1 (echo Install Python 3 first.& pause & exit /b 1)
start "Grade 4 local server" "%ComSpec%" /k ""%~dp0start-local.cmd""
timeout /t 2 /nobreak >nul
echo Copy the HTTPS trycloudflare.com URL printed below.
cloudflared tunnel --url http://127.0.0.1:8765
pause
