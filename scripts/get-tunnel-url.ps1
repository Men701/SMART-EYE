$ErrorActionPreference = "Stop"
$compose = @(
  "--env-file", ".env.lab13",
  "-f", "docker-compose.yml",
  "-f", "docker-compose.lab12.yml",
  "-f", "docker-compose.lab13.yml"
)
$logs = & docker compose @compose logs --no-color --tail=100 cloudflared 2>&1
$url = [regex]::Match(($logs -join "`n"), 'https://[a-z0-9-]+\.trycloudflare\.com').Value
if ($url) {
  Write-Host "Уақытша SmartEye мекенжайы: $url"
  Write-Host "Бұл URL cloudflared контейнері жұмыс істегенде ғана жарамды."
} else {
  Write-Host ($logs -join "`n")
  Write-Error "Quick Tunnel URL табылмады. Контейнер журналын тексеріңіз."
}
