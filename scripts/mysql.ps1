# Bootstrap a project-owned loopback instance, leaving any system MySQL service untouched.
$ErrorActionPreference = 'Stop'
if ($env:TAIPU_DSN) { return }
$mysqlHome = Join-Path $env:LOCALAPPDATA 'TaipuGallery'
$data = Join-Path $mysqlHome 'data'
$config = Join-Path $mysqlHome 'instance.json'
$bootstrap = Join-Path $mysqlHome 'init.sql'
$log = Join-Path $mysqlHome 'mysql.err'
$daemon = (Get-Command mysqld.exe).Source
$port = 33307
$utf8 = [System.Text.UTF8Encoding]::new($false)
function New-TaipuRandomKey {
    $bytes = New-Object byte[] 32
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    $generator.GetBytes($bytes)
    $generator.Dispose()
    return -join ($bytes | ForEach-Object { $_.ToString('x2') })
}
if (!(Test-Path -LiteralPath $config)) {
    if (Test-Path -LiteralPath $data) { throw 'Existing data directory without matching instance.json' }
    New-Item -ItemType Directory -Force -Path $mysqlHome | Out-Null
    $secrets = @{root=New-TaipuRandomKey; app=New-TaipuRandomKey}
    [IO.File]::WriteAllText($config, ($secrets | ConvertTo-Json), $utf8)
}
$secrets = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
if (!(Test-Path -LiteralPath (Join-Path $data 'mysql'))) {
    $sql = @(
        "ALTER USER 'root'@'localhost' IDENTIFIED BY '$($secrets.root)';"
        "CREATE DATABASE IF NOT EXISTS taipu CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
        "CREATE DATABASE IF NOT EXISTS taipu_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
        "CREATE USER IF NOT EXISTS 'taipu'@'127.0.0.1' IDENTIFIED BY '$($secrets.app)';"
        "GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX, ALTER, REFERENCES ON taipu.* TO 'taipu'@'127.0.0.1';"
        "GRANT ALL ON taipu_test.* TO 'taipu'@'127.0.0.1';"
    )
    [IO.File]::WriteAllLines($bootstrap, $sql, $utf8)
    & $daemon --no-defaults --initialize-insecure "--datadir=$data" "--log-error=$log"
    if ($LASTEXITCODE -ne 0) { throw "Cannot initialize MySQL. See $log" }
}
$env:TAIPU_DSN = "taipu:$($secrets.app)@tcp(127.0.0.1:$port)/taipu"
$env:TAIPU_TEST_DSN = $env:TAIPU_DSN + '_test'
function Test-TaipuDatabase {
    $oldPass = $env:MYSQL_PWD
    try {
        $env:MYSQL_PWD = $secrets.app
        $result = & mysql.exe --no-defaults --host=127.0.0.1 --protocol=tcp --port=$port --user=taipu --database=taipu --connect-timeout=1 --batch --skip-column-names --execute='SELECT 1' 2>$null
        return ($LASTEXITCODE -eq 0 -and $result -eq '1')
    } catch { return $false }
    finally { $env:MYSQL_PWD = $oldPass }
}
if (!(Test-TaipuDatabase)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw "Local MySQL port $port already in use" }
    $options = @('--no-defaults', "--datadir=""$data""", "--port=$port", '--bind-address=127.0.0.1', '--mysqlx=OFF', '--skip-name-resolve', '--skip-log-bin', "--log-error=""$log""")
    if (Test-Path -LiteralPath $bootstrap) { $options += "--init-file=""$bootstrap""" }
    $process = Start-Process -FilePath $daemon -ArgumentList $options -WindowStyle Hidden -PassThru
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 450
        if ($process.HasExited) { throw "MySQL stopped. See $log" }
        if (Test-TaipuDatabase) { break }
    }
}
if (!(Test-TaipuDatabase)) { throw "Database not ready. See $log" }
if (Test-Path -LiteralPath $bootstrap) { Remove-Item -LiteralPath $bootstrap }
Write-Host "MySQL ready at 127.0.0.1:$port"
