# Requires Python with PyInstaller already installed; does not fetch dependencies.
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
& py -3 -m PyInstaller --version
if ($LASTEXITCODE -ne 0) { throw 'Install a reviewed PyInstaller version first in a dedicated virtual environment.' }
& py -3 -m PyInstaller --noconfirm --onedir --name StreamQuiet --add-data 'streamquiet/web;streamquiet/web' run_desktop.py
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
Get-FileHash 'dist/StreamQuiet/StreamQuiet.exe' -Algorithm SHA256
