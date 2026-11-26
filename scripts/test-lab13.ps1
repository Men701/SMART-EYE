param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^https://[a-z0-9-]+\.trycloudflare\.com/?$')]
  [string]$Url
)

$ErrorActionPreference = "Stop"
$base = $Url.TrimEnd('/')
$health = Invoke-RestMethod -Uri "$base/health" -TimeoutSec 20
if ($health.status -ne "ok" -or -not $health.ok) { throw "/health сау емес: $($health | ConvertTo-Json -Compress)" }
if ($health.primary_recovery -ne $false -or $health.standby_recovery -ne $true) {
  throw "Primary/standby рөлдері күтілгендей емес: $($health | ConvertTo-Json -Compress)"
}
$nginx = Invoke-WebRequest -UseBasicParsing -Uri "$base/nginx-health" -TimeoutSec 20
if ($nginx.StatusCode -ne 200) { throw "Nginx health: HTTP $($nginx.StatusCode)" }
$adminStatus = 0
try {
  $admin = Invoke-WebRequest -UseBasicParsing -Uri "$base/api/admin/project" -TimeoutSec 20
  $adminStatus = [int]$admin.StatusCode
} catch {
  if ($_.Exception.Response) { $adminStatus = [int]$_.Exception.Response.StatusCode } else { throw }
}
if ($adminStatus -notin @(401, 403)) { throw "Қорғалмаған әкімші API: HTTP $adminStatus" }
$static = Invoke-WebRequest -UseBasicParsing -Uri "$base/static/style.css" -TimeoutSec 20
$staticServer = $static.Headers["X-Static-Served-By"]
if ($static.StatusCode -ne 200 -or $staticServer -notmatch "nginx") {
  throw "Nginx origin static тексерісі өтпеді: HTTP $($static.StatusCode) X-Static-Served-By=$staticServer"
}

Write-Host "HTTPS: OK"
Write-Host "/health: $($health | ConvertTo-Json -Compress)"
Write-Host "/nginx-health: HTTP $($nginx.StatusCode)"
Write-Host "Owner-only API: авторизациясыз HTTP $adminStatus"
Write-Host "/static/style.css: HTTP $($static.StatusCode), X-Static-Served-By=$staticServer (Cloudflare edge Server header is expected)"
