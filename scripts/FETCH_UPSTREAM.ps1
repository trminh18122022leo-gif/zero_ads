# Explicitly fetch only pinned tags; no builds, package installs or execution.
$ErrorActionPreference = 'Stop'
$root = Join-Path (Split-Path -Parent $PSScriptRoot) 'upstream'
New-Item -ItemType Directory -Force -Path $root | Out-Null
$repos = @(
  @{name='Flow-Desktop';url='https://github.com/Flow-Tube/Flow-Desktop.git';tag='v0.1.0-beta4'},
  @{name='Stream-Tube-Desktop';url='https://github.com/Avaneesh-Inamdar/Stream-Tube-Desktop.git';tag='v1.0.4'}
)
$inventory = @()
foreach ($repo in $repos) {
  $dest = Join-Path $root $repo.name
  if (Test-Path $dest) { throw "Existing directory: $dest. Preserved; use a fresh checkout." }
  & git clone --depth 1 --branch $repo.tag -- $repo.url $dest
  if ($LASTEXITCODE -ne 0) { throw "git clone failed: $($repo.name)" }
  $commit = & git -C $dest rev-parse HEAD
  if ($LASTEXITCODE -ne 0) { throw 'git rev-parse failed' }
  $inventory += [PSCustomObject]@{repo=$repo.url;tag=$repo.tag;commit=$commit.Trim();licenseFile=(Test-Path (Join-Path $dest 'LICENSE'))}
}
$inventory | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $root 'inventory.json')
Write-Host 'Source fetched only. Review licenses/dependencies and verify commit signatures before building.'
