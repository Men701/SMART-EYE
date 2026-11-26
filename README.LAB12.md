# SmartEye · зертханалық жұмыс 12

Бұл қосымша конфигурация 11-зертханадағы беттерді, API мен PostgreSQL деректерін сақтап, алдына Nginx reverse proxy қосады. HTTPS `lab.local` атауында жұмыс істейді. Екі frontend web данасы round-robin арқылы сұрауларды бөліседі; API сол web контейнерлерінің Nginx проксиі арқылы беріледі.

```text
Browser → Nginx :80 → 301 HTTPS
Browser → Nginx :443 → web / web_replica → API
                                  ├─ writes → PostgreSQL primary
                                  └─ reads  → PostgreSQL standby
```

## Іске қосу · Windows 10/11

PowerShell-ді `smarteye` жобасының бумасында ашыңыз. `.env.lab12` әлі жоқ болса, мысалдан көшіріп, құпия мәндерді өзгертіңіз. Қолданыстағы `.env.lab12` файлын қайта көшірмеңіз: ондағы өріс шифрлау кілтін ауыстыру бұрын сақталған шифрланған деректерді оқуға әсер етуі мүмкін.

```powershell
Copy-Item .env.example .env.lab12   # тек файл жоқ болса
bash scripts/gen-certs.sh
```

`bash` Git Bash немесе WSL арқылы іске қосылады. Скрипт `nginx/certs/lab.local.crt` және `nginx/certs/lab.local.key` файлдарын жасайды; бұл Compose-тағы нақты сертификат mount жолы. `.gitignore` жеке кілт пен жергілікті сертификатты Git-ке қоспайды. Сертификат өздігінен қол қойылған, сондықтан браузер алғаш ашқанда ескерту көрсетеді.

`lab.local`-ийг localhost руу чиглүүлэхийн тулд Administrator PowerShell-ээс нэг удаа ажиллуул:

```powershell
$hosts = "$env:SystemRoot\System32\drivers\etc\hosts"
if (-not (Select-String -Path $hosts -Pattern '^\s*127\.0\.0\.1\s+lab\.local(\s|$)' -Quiet)) {
  Add-Content -LiteralPath $hosts -Value "`r`n127.0.0.1 lab.local"
}
```

Дараа нь Compose overlay-г шалгаж, асаана:

```powershell
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml config -q
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml up -d --build
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml ps
```

Ашиглах бетүүд:

- Негізгі сайт: `https://lab.local/`
- Қызметтер: `https://lab.local/catalog`
- Пайдаланушы порталы: `https://lab.local/app/`
- Клиент өтінімдері: `https://lab.local/find/`
- Репликация және Lab 12 кластер мониторы: `https://lab.local/lab/`
- API құжаттамасы: `https://lab.local/api/docs`
- Nginx денсаулығы: `https://lab.local/nginx-health`
- Nginx арқылы теңестірілген web/API күйі: `https://lab.local/health`

Lab 12 режимінде хостқа тек Nginx-тің `127.0.0.1:80` және `127.0.0.1:443` порттары жарияланады. API мен екі PostgreSQL порты жабық; web даналары тек Docker желісінде қолжетімді. Бұрынғы `smarteye-v2_pg_primary_v17` және `smarteye-v2_pg_standby_v17` дерекқор томдары сақталады. `docker compose down -v` командасын қолданбаңыз.

## Жасырын қателерді түзету

- Екі web контейнері бірдей `SECRET_KEY` пен DB URL-дерді Compose overlay-дан алады. Lab 12-де session cookie `Secure`, `HttpOnly`, `SameSite=Lax` болады; Lab 11 HTTP режимі өзгермейді.
- `X-Forwarded-Proto` және `X-Forwarded-For` екі Nginx сатысынан API-ға өтеді. Uvicorn тек Docker желісіндегі прокси тақырыптарын қабылдап, HTTPS CSRF cookie-ін дұрыс белгілейді.
- `/health` `status`, `instance`, `primary_recovery`, `standby_recovery` өрістерін қайтарады. `instance` мәні `web-primary-node` немесе `web-replica-node` болады.
- Vite файлдары `static-assets-init` бір реттік сервисі арқылы ортақ volume-ға көшіріледі. Nginx `/assets/` файлдарын тікелей береді; зертхананың тұрақты үлгі жолы `/static/style.css` те қолжетімді. Екеуі де 7 күн кэштеледі.
- Nginx access/error log symlink-тері кәдімгі файлға ауысады; `tail -F` логтарды Docker журналына да шығарады.
- `/api/auth/login`, `/api/auth/register`, `/login`, `/register` жолдары минутына 10 сұраумен шектеледі. Лимит асса, HTTP 429 қайтады.
- HTTPS жауабында `X-Upstream-Node`, CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` тақырыптары бар.

Кластер монитор `/lab/` бетінде алты `/health` сұрауын жіберіп, қай web данасы жауап бергенін және primary/standby күйін көрсетеді. Қолданыстағы dark/light theme, SEO/OG метадеректері, loading/error күйлері, toast, форма тексеруі, skeleton, mobile layout, accessibility және analytics дайындығы сол қалпында қалады.

## Тексеру

Жоба каталогында PowerShell:

```powershell
./scripts/test-lab12.ps1
```

Скрипт HTTP→HTTPS редиректін, HTTPS жауапты, `/assets/` және `/static/style.css` кэшін, алты health сұрауын, primary/standby recovery мәндерін, streaming репликациясын, standby read-only режимін, web failover-ды және Nginx журналын тексереді. Failover сынағында `web` қысқа уақытқа тоқтап, кейін автоматты түрде қайта іске қосылады.

Қолмен тексеру керек болса (`curl.exe` DNS mapping-ті hosts файлын өзгертпей қолданады):

```powershell
curl.exe -I --resolve lab.local:80:127.0.0.1 http://lab.local/
1..6 | ForEach-Object { curl.exe -k -sS --resolve lab.local:443:127.0.0.1 https://lab.local/health }
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec nginx nginx -t
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec nginx tail -n 30 /var/log/nginx/access.log
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec postgres_primary psql -U smarteye -d smarteye -c "SELECT client_addr,state,sync_state FROM pg_stat_replication;"
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec postgres_standby psql -U smarteye -d smarteye -c "SELECT pg_is_in_recovery();"
```

Бірінші `curl` `301` және `Location: https://lab.local/` қайтарады. `/health` алты рет шақырылғанда `instance` екі web node атауы арасында ауысуы керек; `primary_recovery=false`, `standby_recovery=true` болуы тиіс.
