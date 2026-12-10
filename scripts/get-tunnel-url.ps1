$ErrorActionPreference = "Stop"
$containerName = "smarteye-cloudflared"
$logs = & docker logs --tail=100 $containerName 2>&1
$exitCode = $LASTEXITCODE
$logText = $logs -join "`n"
if ($exitCode -ne 0) {
  throw "Could not read logs from $containerName. Check that Docker Desktop is running and confirm the container with docker ps."
}

$matches = [regex]::Matches($logText, 'https://[a-z0-9-]+\.trycloudflare\.com')
if ($matches.Count -eq 0) {
  Write-Host $logText
  throw "Quick Tunnel URL was not found in the latest cloudflared logs."
}

$latest = $matches[$matches.Count - 1]
$url = $latest.Value
Write-Output "Quick Tunnel URL: $url"
if ($logText.Substring($latest.Index) -match "Registered tunnel connection") {
  Write-Host "A tunnel connection was registered after this URL appeared."
} else {
  Write-Warning "No registered tunnel connection appears after the latest URL. Check the recent cloudflared logs before using it."
}
Write-Output "This temporary URL works only while cloudflared is running."
