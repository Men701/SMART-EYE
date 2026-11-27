$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$compose = @(
  "--project-directory", $projectRoot,
  "--env-file", (Join-Path $projectRoot ".env.lab13"),
  "-f", (Join-Path $projectRoot "docker-compose.yml"),
  "-f", (Join-Path $projectRoot "docker-compose.lab12.yml"),
  "-f", (Join-Path $projectRoot "docker-compose.lab13.yml")
)
$logs = & docker compose @compose logs --no-color --tail=100 cloudflared 2>&1
$exitCode = $LASTEXITCODE
$url = [regex]::Match(($logs -join "`n"), 'https://[a-z0-9-]+\.trycloudflare\.com').Value
if ($exitCode -ne 0) {
  throw "Could not read cloudflared logs. Check that Docker Desktop and the project are running."
}
if ($url) {
  Write-Output "Quick Tunnel URL: $url"
  Write-Output "This temporary URL works only while cloudflared is running."
} else {
  Write-Host ($logs -join "`n")
  throw "Quick Tunnel URL was not found in the latest cloudflared logs."
}
