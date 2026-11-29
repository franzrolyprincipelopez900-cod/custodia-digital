param([string]$PgBin = 'C:\Program Files\PostgreSQL\18\bin', [ValidateRange(1024,65535)][int]$Port = 55432)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$data = Join-Path $project '.data'
$cluster = Join-Path $data 'postgres'
$credentials = Join-Path $data 'postgres-config.json'
New-Item -ItemType Directory -Path $data -Force | Out-Null
foreach ($bin in @('initdb','pg_ctl','psql')) {
    if (-not (Test-Path -LiteralPath (Join-Path $PgBin "$bin.exe"))) { throw "No se encontró $bin en $PgBin." }
}
function New-LocalKey {
    $buffer = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($buffer) } finally { $rng.Dispose() }
    [Convert]::ToBase64String($buffer).TrimEnd('=').Replace('+','-').Replace('/','_')
}
if (Test-Path -LiteralPath $credentials) {
    $config = Get-Content -Raw -LiteralPath $credentials | ConvertFrom-Json
    $Port = $config.port
} else {
    $config = [pscustomobject]@{port=$Port; bootstrap=(New-LocalKey); app=(New-LocalKey)}
    $config | ConvertTo-Json | Set-Content -LiteralPath $credentials -Encoding utf8NoBOM
}
if (-not (Test-Path -LiteralPath (Join-Path $cluster 'PG_VERSION'))) {
    $pwFile = Join-Path $data 'initdb-password.tmp'
    $config.bootstrap | Set-Content -LiteralPath $pwFile -Encoding ascii
    try {
        & (Join-Path $PgBin 'initdb.exe') -D $cluster -U custodia_bootstrap -A scram-sha-256 --encoding=UTF8 --locale=C --pwfile=$pwFile
        if ($LASTEXITCODE -ne 0) { throw 'Falló la inicialización de PostgreSQL.' }
    } finally { Remove-Item -LiteralPath $pwFile -ErrorAction SilentlyContinue }
}
$null = & (Join-Path $PgBin 'pg_ctl.exe') -D $cluster status
if ($LASTEXITCODE -ne 0) {
    & (Join-Path $PgBin 'pg_ctl.exe') -D $cluster -l (Join-Path $data 'postgres.log') -o "-h 127.0.0.1 -p $Port" -w start
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo iniciar PostgreSQL local.' }
}
$env:PGPASSWORD = $config.bootstrap
try {
    $sql = @"
select 'create role anon nologin' where not exists(select 1 from pg_roles where rolname='anon') \gexec
select 'create role authenticated nologin' where not exists(select 1 from pg_roles where rolname='authenticated') \gexec
select format('create role custodia_app login password %L', '$($config.app)') where not exists(select 1 from pg_roles where rolname='custodia_app') \gexec
grant authenticated to custodia_app;
select 'create database custodia owner custodia_app' where not exists(select 1 from pg_database where datname='custodia') \gexec
revoke connect on database custodia from public;
"@
    $sql | & (Join-Path $PgBin 'psql.exe') -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p $Port -U custodia_bootstrap -d postgres
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar la base custodia.' }
} finally { Remove-Item Env:\PGPASSWORD }
$env:CD_DATABASE_URL = "postgresql://custodia_app:$($config.app)@127.0.0.1:$Port/custodia"
Push-Location -LiteralPath $project
try { node scripts/setup.mjs --native } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw 'Falló la aplicación de las migraciones.' }
Write-Output "PostgreSQL disponible en 127.0.0.1:$Port. Base custodia. Usuario custodia_app."

