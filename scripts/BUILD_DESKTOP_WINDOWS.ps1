# Run on Windows x64 from source. Build-time internet, Node.js LTS and Python 3.10+ required.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
function Run-Checked([string]$Exe,[string[]]$ArgList) {
    & $Exe @ArgList
    if ($LASTEXITCODE -ne 0) { throw "Failed: $Exe $($ArgList -join ' ')" }
}
if (-not [Environment]::Is64BitOperatingSystem -or $env:OS -ne 'Windows_NT') { throw 'Windows x64 required.' }
$hasSystemPyInstaller = $false
try {
    & py -3 -m PyInstaller --version *> $null
    if ($LASTEXITCODE -eq 0) { $hasSystemPyInstaller = $true }
} catch {}
if ($hasSystemPyInstaller) {
    $PythonArgs = @('-3')
    $PythonExe = 'py'
    Run-Checked $PythonExe ($PythonArgs + @('-m','unittest','discover','-s','tests','-p','test_*.py'))
} else {
    Run-Checked 'py' @('-3','-m','venv','.build-venv')
    $PythonExe = Join-Path (Get-Location) '.build-venv\Scripts\python.exe'
    $PythonArgs = @()
    Run-Checked $PythonExe @('-m','pip','install','pyinstaller>=6.16.0')
    Run-Checked $PythonExe @('-m','unittest','discover','-s','tests','-p','test_*.py')
}
Run-Checked 'npm.cmd' @('install','--include=optional','--foreground-scripts','--no-audit','--no-fund')
Run-Checked 'npm.cmd' @('test')
Run-Checked 'npm.cmd' @('run','setup:brave')
Run-Checked 'npm.cmd' @('run','check:strict')
Run-Checked 'npm.cmd' @('run','check:electron')
if ($env:SQ_REQUIRE_BRAVE_RUST -eq '1') { Run-Checked 'node' @('desktop/check-filters.cjs','--brave') }
if ($env:SQ_REQUIRE_RESOURCES -eq '1') { Run-Checked 'node' @('desktop/check-filters.cjs','--resources') }
if ($env:SQ_REQUIRE_MEDIA -eq '1' -or (Test-Path 'runtime/media/manifest.json')) { Run-Checked 'npm.cmd' @('run','check:media') } else { Write-Warning 'Media binaries not staged. Embedded web and local playback only; optional mpv/yt-dlp need PATH.' }
$WebData = (Join-Path (Get-Location).Path 'streamquiet\web') + ';streamquiet/web'
Run-Checked $PythonExe ($PythonArgs + @('-m','PyInstaller','--noconfirm','--clean','--onedir','--console','--name','StreamQuietHub','--distpath','build-backend','--workpath','build-work','--specpath','build-work','--paths',(Get-Location).Path,'--hidden-import','streamquiet.universal','--add-data',$WebData,'hub_entry.py'))
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$expected = @("release\StreamQuiet-$version-Setup-x64.exe", "release\StreamQuiet-$version-Portable-x64.exe")
foreach ($file in $expected) { if (Test-Path $file) { throw "Existing artifact: $file. Move it out of release/ before rebuilding." } }
$buildArgs = @('run','dist:win','--','--publish','never')
if ($env:SQ_REQUIRE_SIGNED -eq '1') { $buildArgs += '--config.forceCodeSigning=true' }
Run-Checked 'npm.cmd' $buildArgs
$artifacts = @($expected | ForEach-Object { if (-not (Test-Path $_)) { throw "Missing artifact: $_" }; Get-Item $_ })
foreach ($artifact in $artifacts) { if ($artifact.Length -lt 1000000) { throw "Artifact unexpectedly small: $($artifact.Name)" } }
$evidence = @('StreamQuiet build runtime evidence', (Get-Date -Format o), ('Node '+(& node -v)), ('npm '+(& npm.cmd -v)))
$strictEvidence = & npm.cmd run check:strict 2>&1
if ($LASTEXITCODE -ne 0) { throw 'Post-build native source probe failed.' }
$electronEvidence = & npm.cmd run check:electron 2>&1
if ($LASTEXITCODE -ne 0) { throw 'Post-build Electron source probe failed.' }
$evidence + $strictEvidence + $electronEvidence | Set-Content -Encoding UTF8 release\BUILD_RUNTIME_EVIDENCE.txt
$artifacts | Get-FileHash -Algorithm SHA256 | Format-Table -AutoSize
$artifacts | Get-FileHash -Algorithm SHA256 | ForEach-Object { "$($_.Hash)  $([IO.Path]::GetFileName($_.Path))" } | Set-Content -Encoding ascii release\SHA256SUMS.txt
if ($env:SQ_REQUIRE_SIGNED -eq '1') {
    foreach ($artifact in $artifacts) {
        if ((Get-AuthenticodeSignature $artifact.FullName).Status -ne 'Valid') { throw "Authenticode verification failed: $($artifact.Name)" }
    }
    Write-Host 'Authenticode checks passed. Windows functional acceptance still required.'
} else { Write-Host 'Built Windows artifacts; signing not required or verified. Functional acceptance still required.' }
