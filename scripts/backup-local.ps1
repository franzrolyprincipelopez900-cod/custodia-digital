param([string]$PgBin = 'C:\Program Files\PostgreSQL\18\bin', [switch]$Verify)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$data = Join-Path $project '.data'
$config = Get-Content -Raw -LiteralPath (Join-Path $data 'postgres-config.json') | ConvertFrom-Json
$dir = Join-Path $data 'backups'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$archive = Join-Path $dir "custodia-$timestamp.backup"
$connection = @('-h','127.0.0.1','-p',[string]$config.port)
$psql = Join-Path $PgBin 'psql.exe'
$env:PGPASSWORD = $config.app
try {
    & (Join-Path $PgBin 'pg_dump.exe') @connection -U custodia_app -d custodia -Fc -f $archive
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $archive)) { throw 'Falló la generación del respaldo.' }
    & (Join-Path $PgBin 'pg_restore.exe') -l $archive | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo leer el catálogo del respaldo.' }
    if ($Verify) {
        $checkDb = 'custodia_qa_' + [Guid]::NewGuid().ToString('N').Substring(0,12)
        $env:PGPASSWORD = $config.bootstrap
        & (Join-Path $PgBin 'createdb.exe') @connection -U custodia_bootstrap -O custodia_app $checkDb
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear la base aislada para la restauración.' }
        try {
            $env:PGPASSWORD = $config.app
            & (Join-Path $PgBin 'pg_restore.exe') @connection -U custodia_app -d $checkDb --exit-on-error --no-owner $archive
            if ($LASTEXITCODE -ne 0) { throw 'Falló la restauración de prueba.' }
            $query = "select jsonb_build_object('evaluaciones',(select count(*) from cd.evaluations),'controles',(select count(*) from cd.controls),'evidencias',(select count(*) from cd.evidence),'huellas_incorrectas',(select count(*) from cd.evidence e left join cd.evidence_files f on f.evidence_id=e.id where e.sha256 is distinct from encode(sha256(f.bytes),'hex')));"
            $result = $query | & $psql @connection -U custodia_app -d $checkDb -X -At -v ON_ERROR_STOP=1
            if ($LASTEXITCODE -ne 0) { throw 'No pudo comprobarse la integridad de los archivos restaurados.' }
            $check = $result | ConvertFrom-Json
            if ($check.evidencias -lt 1 -or $check.huellas_incorrectas -ne 0) { throw 'Faltan evidencias o hay huellas diferentes.' }
            Write-Output ('Restauración verificada: ' + $result)
        } finally {
            $env:PGPASSWORD = $config.bootstrap
            if ($checkDb -match '^custodia_qa_[0-9a-f]{12}$') {
                & (Join-Path $PgBin 'dropdb.exe') @connection -U custodia_bootstrap $checkDb
            }
        }
    }
    Get-FileHash -LiteralPath $archive -Algorithm SHA256 | Select-Object Hash,Path
} finally { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }

