# SmartEye Lab 12 — PowerShell тестілеу скрипті
# Қолдану: .\scripts\test-lab12.ps1 (PowerShell, smarteye.jobaqarinda)
$ErrorActionPreference = "Stop"
$compose = "docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml"

Write-Host "=== 1. 5000 порты жабық екенін тексеру ===" -ForegroundColor Cyan
try { $r = Invoke-WebRequest -Uri "http://localhost:5000/" -TimeoutSec 3 -ErrorAction Stop; Write-Host "PORT 5000 АЧЫҚ (ҚАТЕ)" } catch { Write-Host "PORT 5000 ЖАБЫҚ (ДҰРЫС)" }

Write-Host "`n=== 2. HTTP -> HTTPS 301Redirect ===" -ForegroundColor Cyan
try { $r = Invoke-WebRequest -Uri "http://lab.local/" -TimeoutSec 5 -ErrorAction Stop; Write-Host $r.StatusCode $r.StatusDescription; Write-Host $r.Headers.Location } catch { Write-Host "curl ажелды — hosts-ты тексеріңіз" }

Write-Host "`n=== 3. HTTPS арқылы сайт ===" -ForegroundColor Cyan
try { $r = Invoke-WebRequest -Uri "https://lab.local/" -TimeoutSec 5 -ErrorAction Stop -SkipHttpErrorCheck; Write-Host $r.StatusCode $r.StatusDescription } catch { Write-Host "HTTPS ажелды" }

Write-Host "`n=== 4. Statics Nginx арқылы (Cache-Control) ===" -ForegroundColor Cyan
try { $r = Invoke-WebRequest -Uri "https://lab.local/assets/" -TimeoutSec 5 -ErrorAction Stop -SkipHttpErrorCheck; Write-Host $r.Headers } catch { Write-Host "Assets табылмады (build өтпесе шарт)" }

Write-Host "`n=== 5. Nginx health + Web health (Round-Robin) ===" -ForegroundColor Cyan
try { $r = Invoke-WebRequest -Uri "https://lab.local/nginx-health" -TimeoutSec 5 -ErrorAction Stop -SkipHttpErrorCheck; Write-Host $r.Content } catch { Write-Host "Nginx health ажелды" }
for ($i = 1; $i -le 6; $i++) {
  try { $r = Invoke-WebRequest -Uri "https://lab.local/health" -TimeoutSec 5 -ErrorAction Stop -SkipHttpErrorCheck; $d = $r.Content | ConvertFrom-Json; Write-Host "So'rov #$i: instance=$($d.instance) primary_recovery=$($d.primary_recovery) standby_recovery=$($d.standby_recovery)" } catch { Write-Host "So'rov #$i: ажелды" }
}

Write-Host "`n=== 6. Access log (eki upstream IP) ===" -ForegroundColor Cyan
& docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec nginx tail -n 20 /var/log/nginx/access.log 2>$null

Write-Host "`n=== 7. Failover sinaq (web-ni toxtatu) ===" -ForegroundColor Cyan
Write-Host "docker compose stop web — keyin https://lab.local/health tekserilishi kerak"

Write-Host "`n=== Lab 12 sinaq yaklandi ===" -ForegroundColor Green
