@echo off
cd /d "%~dp0"
powershell -NoProfile -File "%~dp0scripts\BUILD_DESKTOP_WINDOWS.ps1"
if errorlevel 1 exit /b 1
pause
