[CmdletBinding()]
param(
  [ValidateSet('Start', 'Stop', 'Status', 'Prepare', 'Reset')]
  [string]$Action = 'Start',
  [ValidateSet('dev', 'test', 'e2e')]
  [string]$Database = 'dev',
  [string]$MariaDbBin = $env:MARIADB_BIN
)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
$stateDir = Join-Path $workspace '.local/mariadb'
$dataDir = Join-Path $stateDir 'data'
$rootIni = Join-Path $stateDir 'root.ini'
$serverIni = Join-Path $stateDir 'server.ini'
$dbNames = @{ dev = 'paroquia_dev'; test = 'paroquia_test'; e2e = 'paroquia_e2e_test' }
$port = 33307

if (!$MariaDbBin) {
  $install = Get-ChildItem "$env:ProgramFiles" -Directory -Filter 'MariaDB*' |
    Where-Object { Test-Path (Join-Path $_.FullName 'bin/mariadbd.exe') } |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (!$install) { throw 'Instale o MariaDB para Windows ou informe -MariaDbBin com o caminho da pasta bin.' }
  $MariaDbBin = Join-Path $install.FullName 'bin'
}

$client = Join-Path $MariaDbBin 'mariadb.exe'
$server = Join-Path $MariaDbBin 'mariadbd.exe'
$installer = Join-Path $MariaDbBin 'mariadb-install-db.exe'
$dumpTool = Join-Path $MariaDbBin 'mariadb-dump.exe'
foreach ($binary in @($client, $server, $installer, $dumpTool)) {
  if (!(Test-Path -LiteralPath $binary -PathType Leaf)) { throw "Executável não encontrado: $binary" }
}

function New-LocalSecret {
  $bytes = New-Object byte[] 32
  $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $random.GetBytes($bytes) } finally { $random.Dispose() }
  return ([BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant())
}

function Invoke-LocalSql([string]$Sql, [string]$Schema) {
  $arguments = @("--defaults-file=$rootIni", '--batch', '--skip-column-names', "--execute=$Sql")
  if ($Schema) { $arguments += "--database=$Schema" }
  $rows = & $client @arguments
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao executar o comando SQL na instância isolada.' }
  return $rows
}

function Test-LocalMariaDb {
  if (!(Test-Path -LiteralPath $rootIni -PathType Leaf)) { return $false }
  try { $actual = & $client "--defaults-file=$rootIni" '--batch' '--skip-column-names' '--connect-timeout=1' '--execute=SELECT @@datadir' 2>$null }
  catch { return $false }
  if ($LASTEXITCODE -ne 0) { return $false }
  $actualPath = [IO.Path]::GetFullPath([string]$actual).TrimEnd('/', '\')
  $expectedPath = [IO.Path]::GetFullPath($dataDir).TrimEnd('/', '\')
  if ($actualPath -ne $expectedPath) { throw 'A porta configurada responde com uma instância MariaDB fora da pasta local.' }
  return $true
}

function Start-LocalMariaDb {
  if (Test-LocalMariaDb) { return }

  $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
  try { $listener.Start() } catch { throw "A porta $port está em uso. Libere-a para iniciar a instância isolada." }
  finally { $listener.Stop() }

  $null = New-Item -ItemType Directory -Path $stateDir -Force
  if (!(Test-Path -LiteralPath $rootIni)) {
    if (Test-Path -LiteralPath $dataDir) { throw 'A pasta de dados existe sem a configuração da instância. Restaure root.ini antes de iniciar.' }
    $secret = New-LocalSecret
    & $installer "--datadir=$dataDir" "--password=$secret" "--port=$port"
    if ($LASTEXITCODE -ne 0) { throw 'A inicialização da pasta de dados do MariaDB falhou.' }
    @"
[client]
protocol=tcp
host=127.0.0.1
port=$port
user=root
password=$secret
"@ | Set-Content -LiteralPath $rootIni -Encoding ascii
  }

  $dataPath = $dataDir.Replace('\', '/')
  $statePath = $stateDir.Replace('\', '/')
  @"
[mariadbd]
datadir="$dataPath"
port=$port
bind-address=127.0.0.1
skip-name-resolve
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
pid-file="$statePath/server.pid"
log-error="$statePath/mariadb.log"
"@ | Set-Content -LiteralPath $serverIni -Encoding ascii
  $process = Start-Process -FilePath $server -ArgumentList "--defaults-file=`"$serverIni`"" -PassThru -WindowStyle Hidden
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    Start-Sleep -Milliseconds 500
    if (Test-LocalMariaDb) { return }
    if ($process.HasExited) { break }
  }
  throw 'Instância isolada indisponível. Consulte .local/mariadb/mariadb.log.'
}

function Initialize-LocalEnvironments {
  foreach ($stage in @('dev', 'test', 'e2e')) {
    $envFile = Join-Path $stateDir "$stage.env"
    if (Test-Path -LiteralPath $envFile -PathType Leaf) { continue }
    $name = $dbNames[$stage]
    $dbPassword = New-LocalSecret
    Invoke-LocalSql "CREATE DATABASE IF NOT EXISTS $name CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS '$name'@'127.0.0.1' IDENTIFIED BY '$dbPassword'; ALTER USER '$name'@'127.0.0.1' IDENTIFIED BY '$dbPassword'; GRANT ALL PRIVILEGES ON $name.* TO '$name'@'127.0.0.1';"
    $nodeMode = if ($stage -eq 'dev') { 'development' } else { 'test' }
    $apiPort = if ($stage -eq 'dev') { 3000 } else { 33080 }
    $frontendPort = if ($stage -eq 'e2e') { 33081 } else { 5173 }
    $jwtSecret = New-LocalSecret
    $throttleSecret = New-LocalSecret
    @"
NODE_ENV=$nodeMode
DATABASE_URL=mysql://$($name):$dbPassword@127.0.0.1:$port/$name
JWT_SECRET=$jwtSecret
THROTTLE_SECRET=$throttleSecret
HOST=127.0.0.1
PORT=$apiPort
CORS_ORIGIN=http://127.0.0.1:$frontendPort,http://localhost:$frontendPort
RUN_DB_INTEGRATION_TESTS=true
PIX_KEY=chave@exemplo.invalid
ALLOW_LOCAL_FIXTURES=true
"@ | Set-Content -LiteralPath $envFile -Encoding ascii
  }
}

function Get-LocalEnvironmentFile([string]$Stage) {
  $envFile = Join-Path $stateDir "$Stage.env"
  $name = $dbNames[$Stage]
  $envLine = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^DATABASE_URL=' }
  if ($envLine -notmatch "^DATABASE_URL=mysql://\w+:\w+@127\.0\.0\.1:$port/$name$") {
    throw "O arquivo $Stage.env não aponta para a base isolada esperada."
  }
  return $envFile
}

function Prepare-LocalSchema([string]$Stage) {
  $envFile = Get-LocalEnvironmentFile $Stage
  # Node gives inherited variables precedence over --env-file. Clear only the variables that affect this command.
  $previous = @{}
  $isolatedVars = @('DATABASE_URL', 'NODE_ENV', 'ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD', 'ALLOW_LOCAL_FIXTURES')
  foreach ($key in $isolatedVars) {
    $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
    Remove-Item -LiteralPath "Env:$key" -ErrorAction SilentlyContinue
  }
  try {
    $schema = Join-Path $workspace 'backend/prisma/schema.prisma'
    $prisma = Join-Path $workspace 'backend/node_modules/prisma/build/index.js'
    $seed = Join-Path $workspace 'backend/prisma/seed.js'
    $generatedSchema = Join-Path $workspace 'backend/node_modules/.prisma/client/schema.prisma'
    if (!(Test-Path -LiteralPath $generatedSchema) -or (Get-FileHash $generatedSchema).Hash -ne (Get-FileHash $schema).Hash) {
      & node $prisma generate --schema $schema
      if ($LASTEXITCODE -ne 0) { throw 'Não foi possível gerar o Prisma Client.' }
    }
    & node "--env-file=$envFile" $prisma migrate deploy --schema $schema
    if ($LASTEXITCODE -ne 0) { throw 'Não foi possível aplicar as migrações.' }
    & node "--env-file=$envFile" $seed
    if ($LASTEXITCODE -ne 0) { throw 'Não foi possível popular a base local.' }
  } finally {
    foreach ($key in $isolatedVars) {
      if ($null -ne $previous[$key]) { [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process') }
    }
  }
}

function Get-DatabaseChecksums([string]$Schema) {
  $tables = @(Invoke-LocalSql 'SHOW TABLES' $Schema)
  foreach ($table in $tables) {
    if ($table -notmatch '^[a-zA-Z0-9_]+$') { throw 'Nome de tabela inesperado durante a validação de backup.' }
    $checksum = (Invoke-LocalSql "CHECKSUM TABLE $table EXTENDED" $Schema) -split "`t", 2
    if ($checksum.Length -ne 2 -or $checksum[1] -notmatch '^\d+$') { throw "Checksum indisponível para $table." }
    "$table=$($checksum[1])"
  }
}

function Reset-LocalTestSchema([string]$Stage) {
  if ($Stage -eq 'dev') { throw 'O reset aceita apenas -Database test ou e2e.' }
  Get-LocalEnvironmentFile $Stage | Out-Null
  $name = $dbNames[$Stage]
  $backups = Join-Path $stateDir 'backups'
  $null = New-Item -ItemType Directory -Path $backups -Force
  $stamp = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ') + [guid]::NewGuid().ToString('N').Substring(0, 6)
  $backup = Join-Path $backups "$name-$stamp.sql"
  $restore = "paroquia_restore_$stamp"

  & $dumpTool "--defaults-file=$rootIni" '--single-transaction' '--routines' '--events' "--result-file=$backup" $name
  if ($LASTEXITCODE -ne 0 -or (Get-Item -LiteralPath $backup).Length -eq 0) {
    throw 'O dump da base isolada falhou. A base não foi alterada.'
  }
  $expected = Get-DatabaseChecksums $name
  Invoke-LocalSql "CREATE DATABASE $restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
  try {
    Invoke-LocalSql "SOURCE $($backup.Replace('\', '/'))" $restore | Out-Null
    $actual = Get-DatabaseChecksums $restore
    if (($expected -join "`n") -ne ($actual -join "`n")) { throw 'A validação dos dados restaurados falhou. A base não foi alterada.' }
    Write-Output "Restauração e checksums validados para $(@($actual).Count) tabelas. Backup local: $backup"
  } finally {
    Invoke-LocalSql "DROP DATABASE $restore"
  }
  Invoke-LocalSql "DROP DATABASE $name; CREATE DATABASE $name CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
  Prepare-LocalSchema $Stage
}

switch ($Action) {
  'Stop' {
    if (Test-LocalMariaDb) { Invoke-LocalSql 'SHUTDOWN' }
    Write-Output 'Instância MariaDB isolada encerrada.'
  }
  'Status' {
    if (!(Test-LocalMariaDb)) { throw 'Instância MariaDB isolada indisponível.' }
    $version = Invoke-LocalSql 'SELECT VERSION()'
    Write-Output "MariaDB $version disponível em 127.0.0.1:$port."
  }
  default {
    if ($Action -eq 'Reset' -and $Database -eq 'dev') { throw 'O reset aceita apenas -Database test ou e2e.' }
    Start-LocalMariaDb
    Initialize-LocalEnvironments
    if ($Action -eq 'Prepare') { Prepare-LocalSchema $Database }
    if ($Action -eq 'Reset') { Reset-LocalTestSchema $Database }
    Write-Output "MariaDB isolado disponível em 127.0.0.1:$port."
  }
}
