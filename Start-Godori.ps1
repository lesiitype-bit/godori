$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCommand) { throw 'Node.js is required to run the local server.' }
if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'dist/local/index.html'))) { throw 'Build missing. Run npm run build first.' }
$isRunning = $false
try {
  $health = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/health' -TimeoutSec 2
  $isRunning = $health.app -eq 'godori-rooftop' -and $health.ready
} catch { }
if (-not $isRunning) {
  $logFolder = Join-Path $projectRoot '.local'
  New-Item -ItemType Directory -Path $logFolder -Force | Out-Null
  $serverProcess = Start-Process -FilePath $nodeCommand.Source -ArgumentList 'scripts/serve.mjs' -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logFolder 'server.log') -RedirectStandardError (Join-Path $logFolder 'server-error.log')
  $serverProcess.Id | Set-Content -LiteralPath (Join-Path $logFolder 'server.pid')
  for ($attempt = 0; $attempt -lt 20; $attempt++) {
    Start-Sleep -Milliseconds 250
    try { $health = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/health' -TimeoutSec 1; if ($health.app -eq 'godori-rooftop' -and $health.ready) { $isRunning = $true; break } } catch { }
    if ($serverProcess.HasExited) { break }
  }
  if (-not $isRunning) { throw 'Could not start Godori. Check .local/server-error.log; port 3000 may be in use.' }
}
Start-Process 'http://localhost:3000/'
