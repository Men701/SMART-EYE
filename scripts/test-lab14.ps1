param(
  [string]$Url = "https://lab.local"
)

$ErrorActionPreference = "Stop"
if ($Url -notmatch '^https://lab\.local/?$') {
  throw "For safety, this test only accepts https://lab.local. Check only your own Quick Tunnel URL manually with curl and SecurityHeaders."
}

$projectRoot = Split-Path -Parent $PSScriptRoot
$compose = @(
  "--project-name", "smarteye-v2",
  "--project-directory", $projectRoot,
  "-f", (Join-Path $projectRoot "docker-compose.yml"),
  "-f", (Join-Path $projectRoot "docker-compose.lab12.yml")
)
$base = "https://lab.local"

Write-Host "=== Nginx configuration ===" -ForegroundColor Cyan
& docker compose @compose exec -T nginx nginx -t
if ($LASTEXITCODE -ne 0) { throw "nginx -t failed" }

Write-Host "`n=== HTTPS response and security headers ===" -ForegroundColor Cyan
$response = & curl.exe -k -sS -D - -o NUL -w "`n__STATUS__:%{http_code}`n" "$base/"
if ($LASTEXITCODE -ne 0) { throw "Could not request $base/" }
$statusLine = $response | Where-Object { $_ -match "^__STATUS__:" } | Select-Object -First 1
$status = if ($statusLine) { [int]($statusLine -replace "^__STATUS__:", "") } else { 0 }
if ($status -ne 200) { throw "Expected HTTP 200, got $status" }

$requiredHeaders = [ordered]@{
  "Strict-Transport-Security" = "(?i)^max-age=31536000;\s*includeSubDomains$"
  "Content-Security-Policy" = "(?i)(?=.*default-src 'self')(?=.*object-src 'none')(?=.*frame-ancestors 'none')"
  "X-Content-Type-Options" = "(?i)^nosniff$"
  "X-Frame-Options" = "(?i)^DENY$"
  "Referrer-Policy" = "(?i)^strict-origin-when-cross-origin$"
  "Permissions-Policy" = "(?i)^camera=\(\), microphone=\(\), geolocation=\(\)$"
  "Cross-Origin-Opener-Policy" = "(?i)^same-origin$"
}
foreach ($entry in $requiredHeaders.GetEnumerator()) {
  $name = $entry.Key
  $lines = @($response | Where-Object { $_ -match "(?i)^$([regex]::Escape($name)):" })
  if ($lines.Count -ne 1) {
    throw "Expected exactly one $name response header, got $($lines.Count)"
  }
  $value = ($lines[0] -replace '^[^:]+:\s*', "").Trim()
  if ($value -notmatch $entry.Value) {
    throw "Unexpected $name value: $value"
  }
  Write-Host "$name`: $value"
}

$serverHeaders = @($response | Where-Object { $_ -match "(?i)^Server:" })
if ($serverHeaders.Count -ne 1) {
  throw "Expected exactly one Server response header, got $($serverHeaders.Count)"
}
if ($serverHeaders[0] -match "(?i)^Server:\s*nginx/\d") {
  throw "Nginx version is exposed in the Server response header"
}
Write-Host "HTTPS homepage: HTTP $status"

foreach ($path in @("/health", "/static/style.css")) {
  $code = & curl.exe -k -sS -o NUL -w "%{http_code}" "$base$path"
  if ($LASTEXITCODE -ne 0 -or $code -ne "200") {
    throw "$path returned HTTP $code (expected 200)"
  }
  Write-Host "$path`: HTTP $code"
}

Write-Host "`n=== Local-only rate-limit check (80 requests) ===" -ForegroundColor Cyan
$loadCommand = 'for i in $(seq 1 80); do wget -qO /dev/null http://127.0.0.1:8080/ & done; wait'
& docker compose @compose exec -T nginx sh -c $loadCommand
if ($LASTEXITCODE -ne 0) { throw "Local Nginx request test failed" }

$logs = & docker compose @compose logs --no-color --since=2m nginx 2>&1
$logText = $logs -join "`n"
if ($logText -notmatch "status=429") {
  throw "No status=429 entry found in recent Nginx logs"
}
if ($logText -notmatch 'limiting requests.*zone "per_ip"') {
  throw "No rate-limit rejection found in recent Nginx error logs"
}
if ($logText -notmatch 'limiting connections by zone "per_ip_conn"') {
  throw "No connection-limit rejection found in recent Nginx error logs"
}
Write-Host "Nginx logs confirm HTTP 429, rate-limit, and connection-limit rejections"

$normalCode = & curl.exe -k -sS -o NUL -w "%{http_code}" "$base/"
if ($LASTEXITCODE -ne 0 -or $normalCode -ne "200") {
  throw "Normal request after the test returned HTTP $normalCode (expected 200)"
}
Write-Host "Normal request after the local test: HTTP $normalCode"
