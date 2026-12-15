@echo off
cd /d "%~dp0"
where npm.cmd >nul 2>nul || (echo Can cai Node.js LTS truoc. & pause & exit /b 1)
if not exist node_modules\electron\package.json (
  call npm.cmd install --include=optional --foreground-scripts --no-audit --no-fund
  if errorlevel 1 (echo Cai dependencies that bai. & pause & exit /b 1)
)
call npm.cmd run check:strict
if errorlevel 1 (
  echo Brave Rust chua san sang. Chay npm.cmd run setup:brave de build native.
  echo Khong danh dau ban nay la dat chuan chong quang cao.
  choice /C YN /M "Tiep tuc thu nghiem voi Ghostery fallback"
  if errorlevel 2 exit /b 1
)
call npm.cmd start
if errorlevel 1 pause
