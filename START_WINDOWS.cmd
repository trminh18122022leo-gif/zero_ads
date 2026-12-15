@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (py -3 -m streamquiet.server) else (python -m streamquiet.server)
if errorlevel 1 pause
