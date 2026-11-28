@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (echo Install Python 3 first.& pause & exit /b 1)
if not exist .site mkdir .site
copy /y index.html .site\index.html >nul
echo Open http://127.0.0.1:8765
py -3 -m http.server 8765 --bind 127.0.0.1 --directory .site
pause
