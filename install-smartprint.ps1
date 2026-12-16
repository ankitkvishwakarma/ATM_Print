$ErrorActionPreference = "Stop"
$node = Get-Command node.exe -ErrorAction Stop
$pnpm = Get-Command pnpm.cmd -ErrorAction Stop
$nodeMajor = & $node.Source -p "process.versions.node.split('.')[0]"
if ([int]$nodeMajor -lt 24) { throw "Install Node.js 24 LTS before installing SmartPrint." }

$root = Join-Path $env:LOCALAPPDATA "SmartPrint"
$data = Join-Path $root "data"
$app = Join-Path $root ("app-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $app, $data | Out-Null

foreach ($file in @("package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.base.json", "start-smartprint.cmd")) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $app
}
foreach ($folder in @("apps", "packages")) {
    & robocopy.exe (Join-Path $PSScriptRoot $folder) (Join-Path $app $folder) /E /XD node_modules .next dist /XF *.db *.db-* *.tsbuildinfo .env* /R:1 /W:1 /NFL /NDL /NJH /NJS /NP
    if ($LASTEXITCODE -ge 8) { throw "Unable to copy SmartPrint source files." }
}

$schema = Join-Path $app "packages\database\prisma"
$targetMigrations = Join-Path $data "migrations"
New-Item -ItemType Directory -Force -Path $targetMigrations | Out-Null
Copy-Item -LiteralPath (Join-Path $schema "schema.prisma") -Destination $data -Force
Get-ChildItem -LiteralPath (Join-Path $schema "migrations") | Copy-Item -Destination $targetMigrations -Recurse -Force

Push-Location $app
try {
    & $pnpm.Source install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw "SmartPrint dependency installation failed." }
    & $pnpm.Source build
    if ($LASTEXITCODE -ne 0) { throw "SmartPrint build failed." }
    $engineDir = & $node.Source -p "require('path').dirname(require.resolve('@prisma/engines/package.json', { paths: [require('path').dirname(require.resolve('./packages/database/node_modules/prisma/package.json'))] }))"
    if ($LASTEXITCODE -ne 0) { throw "Unable to locate the installed Prisma schema engine." }
    $migrationEnv = @{
        PRISMA_SCHEMA_ENGINE_BINARY = Join-Path $engineDir "schema-engine-windows.exe"
        RUST_LOG = "debug"
        RUST_BACKTRACE = "1"
        CHECKPOINT_DISABLE = "1"
    }
    $previous = @{}
    try {
        foreach ($name in $migrationEnv.Keys) {
            $previous[$name] = [Environment]::GetEnvironmentVariable($name, "Process")
            [Environment]::SetEnvironmentVariable($name, $migrationEnv[$name], "Process")
        }
        & $node.Source "packages/database/node_modules/prisma/build/index.js" migrate deploy --schema (Join-Path $data "schema.prisma")
        if ($LASTEXITCODE -ne 0) { throw "SmartPrint database migration failed." }
    } finally {
        foreach ($name in $previous.Keys) {
            [Environment]::SetEnvironmentVariable($name, $previous[$name], "Process")
        }
    }
} finally {
    Pop-Location
}

$shell = New-Object -ComObject WScript.Shell
$programs = [Environment]::GetFolderPath("Programs")
$shortcut = $shell.CreateShortcut((Join-Path $programs "SmartPrint.lnk"))
$shortcut.TargetPath = Join-Path $app "start-smartprint.cmd"
$shortcut.WorkingDirectory = $app
$shortcut.WindowStyle = 7
$shortcut.Save()
Write-Host "SmartPrint installed. Open SmartPrint from the Start menu."
