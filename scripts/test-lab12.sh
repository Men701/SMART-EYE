#!/bin/sh
# SmartEye Lab 12 — 5-бөлімге жаратай дайын сынақ скрипті
# Қолдану: sh scripts/test-lab12.sh
set -e

echo "=== 1. 5000 порты жабық екенін тексеру ==="
(curl -s -o /dev/null -w "%{http_code}" http://localhost:5000/ 2>/dev/null && echo " PORT 5000 АЧЫҚ (қате)") || echo "PORT 5000 ЖАБЫҚ (durys)"

echo ""
echo "=== 2. HTTP -> HTTPS 301Redirect ==="
curl -s -I http://lab.local/ | grep -i "location\|HTTP/" || echo "curl ажелды — hosts-ты тексеріңіз"

echo ""
echo "=== 3. HTTPS арқылы сайт ==="
curl -k -s -I https://lab.local/ | head -5

echo ""
echo "=== 4. Statics Nginx арқылы (Cache-Control) ==="
curl -k -s -I https://lab.local/assets/ 2>/dev/null | grep -i "cache-control\|server" || echo "Assets табылмады (build keçkirilse şart)"

echo ""
echo "=== 5. Nginx health + Web health (Round-Robin) ==="
curl -k -s https://lab.local/nginx-health
echo ""
for i in 1 2 3 4 5 6; do
  echo -n "So'rov #$i: "
  curl -k -s https://lab.local/health | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('instance','?'), '| primary_recovery=', d.get('primary_recovery','?'), '| standby_recovery=', d.get('standby_recovery','?'))" 2>/dev/null || curl -k -s https://lab.local/health
done

echo ""
echo "=== 6. Access log (ikki upstream IP) ==="
docker compose -f docker-compose.yml -f docker-compose.lab12.yml exec nginx tail -n 20 /var/log/nginx/access.log 2>/dev/null || echo "Docker Compose немесе nginx іске қосылмаған"

echo ""
echo "=== 7. Failover sinaq (web-ni toxtatu) ==="
echo "docker compose stop web — keyin https://lab.local/health tekserilishi kerak"

echo ""
echo "=== Lab 12 sinaq yaklandi ==="
