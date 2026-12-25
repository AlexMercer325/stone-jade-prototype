param([switch]$SkipBuild)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$exe=Join-Path $root '.local\taipu.exe'
if (!(Get-Command go.exe -ErrorAction SilentlyContinue) -and (Test-Path "$env:LOCALAPPDATA\AIChineseDev\tools\go\bin\go.exe")) {
    $env:Path="$env:LOCALAPPDATA\AIChineseDev\tools\go\bin;$env:Path"
}
$env:TAIPU_WEB = Join-Path $root 'web\dist'
if (!$SkipBuild -or !(Test-Path $exe) -or !(Test-Path "$env:TAIPU_WEB\index.html")) {
    Push-Location (Join-Path $root 'web')
    try {
        if (!(Test-Path 'node_modules\.bin\vue-tsc.cmd')) {
            & npm.cmd ci --no-audit --no-fund
            if ($LASTEXITCODE) { throw 'Cannot install web dependencies' }
        }
        & npm.cmd run build
        if ($LASTEXITCODE) { throw 'Web build failed' }
    } finally { Pop-Location }
    Push-Location (Join-Path $root 'server')
    try {
        & go.exe build -o $exe .
        if ($LASTEXITCODE) { throw 'Go build failed' }
    } finally { Pop-Location }
}
. (Join-Path $root 'scripts\mysql.ps1')
& $exe
