# SmartEye

SmartEye — дүкендердегі жоғалған заттарды, қауіпсіздік оқиғаларын және клиент өтінімдерін бір жұмыс ағынында басқаруға арналған MVP. Қызметкер оқиғаны тіркейді, жауапты адам оны тексереді, ал затты сақтау мен клиентке қайтару барысы жүйеде жазылады.

**Қазіргі шектеу:** бұл нұсқа тірі камерадан автоматты AI анықтау жасамайды. Оқиғаны адам тексереді; жүз тану қолданылмайды. Quick Tunnel — уақытша оқу демонстрациясы, production хостинг емес.

## Іске асқан мүмкіндіктер

- React/Vite клиент порталы және FastAPI қызмет API-і.
- Қызметкер/әкімші панелі: оқиғалар, тексеру, табылған заттар, сақтау есебі, клиент өтінімдері, камералар, қызметкерлер және аудит журналы.
- Рөлге негізделген серверлік рұқсат; жоба паспорты тек `owner` рөліне ашық.
- Жоба паспорты: проблема мен сегмент, үш балама, нарық дереккөзі, TAM/SAM/SOM есептері, сұхбат саны және MVP шешімі.
- PostgreSQL primary-ға жазу және standby-дан оқу; WAL streaming репликациясы.
- Lab 12: Nginx HTTPS reverse proxy, екі frontend данасы, round-robin, статиканы тікелей беру және web failover.
- Lab 13: Cloudflare Quick Tunnel арқылы уақытша сыртқы HTTPS сілтеме.
- Loading/skeleton/error күйлері, toast, форма тексеруі, dark/light theme, responsive беттер, SEO/Open Graph және analytics дайындығы.

## Архитектура

```text
Браузер
  └─ Nginx → web / web_replica (React/Vite frontend)
                 └─ API (FastAPI)
                      ├─ жазу, аутентификация, әкімшілік өзгерістер → PostgreSQL primary
                      └─ каталог және есеп оқу → PostgreSQL standby
                                                        ↑ WAL streaming

Quick Tunnel (қосымша) → Nginx ішкі :8080
```

Lab 12-де сыртқы кіру Nginx-тің `127.0.0.1:80` және `127.0.0.1:443` порттарымен шектеледі. Lab 13-те cloudflared контейнері Nginx-тің Docker желісіндегі `:8080` портына қосылады; бұл порт хостқа жарияланбайды. PostgreSQL пен API туннель арқылы тікелей ашылмайды.

## Репозиторий құрылымы

```text
backend/                  FastAPI, DB модельдері, қауіпсіздік және API маршруттары
frontend/                 React/Vite беттері мен ортақ UI компоненттері
db/                       PostgreSQL primary/standby баптауы және SQL
nginx/                    HTTPS reverse proxy, upstream және static конфигурациясы
infra/nginx/              Негізгі режимдегі frontend Nginx конфигурациясы
scripts/                  Сертификат, owner setup, tunnel және тексеру құралдары
tests/                    API, workflow және project passport тесттері
docs/screens/              Есепке арналған интерфейс скриншоттары
docker-compose.yml         Негізгі жергілікті стек
docker-compose.lab12.yml   HTTPS және екі web данасы бар overlay
docker-compose.lab13.yml   Cloudflare Quick Tunnel overlay
```

Скриншоттар есеп дәлелі болғандықтан сақталған. PowerShell және shell скрипттері Windows пен Linux/WSL орталарын қолдайды. Генерацияланған `node_modules`, `dist`, дерекқор dump-тары, `.env` және жеке TLS кілттері репозиторийге қосылмайды.

## Қажетті құралдар

- Windows 10/11, Docker Desktop және Docker Compose v2.
- Lab 12/13 үшін OpenSSL және Git Bash немесе WSL.
- Lab 13 сыртқы көрсету үшін интернет байланысы.

## Жергілікті іске қосу · негізгі Compose

PowerShell-ді репозиторий түбірінде ашыңыз:

```powershell
Copy-Item .env.example .env   # .env жоқ кезде ғана
```

`.env` ішіндегі әдепкі құпияларды жергілікті стендке дейін ауыстырыңыз. `.env.example` — тек үлгі; `.env` GitHub-қа салынбайды.

```powershell
docker compose config
docker compose up -d --build
docker compose ps
```

Негізгі беттер:

- Басты бет: http://localhost:8082/
- Қызметтер каталогы: http://localhost:8082/catalog
- Қызметкер/әкімші порталы: http://localhost:8082/app/
- Клиент өтінімдері: http://localhost:8082/find/
- Репликация мониторы: http://localhost:8082/lab/
- API құжаттамасы: http://localhost:8000/api/docs
- API health: http://localhost:8000/api/health және http://localhost:8000/health

**Негізгі Compose қауіпсіздік ескертуі:** осы оқу режимінде web, API және PostgreSQL порттары хостқа жарияланады. Оны тек сенімді жергілікті ортада қолданыңыз. Сыртқы көрсетілім үшін төмендегі Lab 12/13 overlay-лерін пайдаланыңыз.

Демо тіркелгілер жергілікті режимде seed арқылы жасалады. Құпиясөздерді README-ге немесе чатқа жазбаңыз. Клиент тіркелуінде рөлді пайдаланушы таңдай алмайды; рөлді backend береді.

## PostgreSQL және деректерді бағыттау

- Тіркелу, кіру, профиль және CRUD өзгерістері primary-ға жіберіледі.
- Каталог, ашық оқу және есеп сұраулары standby-дан оқылады.
- Репликация асинхронды болуы мүмкін; primary-дағы соңғы өзгеріс standby-да сәл кешігіп көрінуі ықтимал.
- Standby — read-only реплика; ол backup немесе автоматты failover жүйесі емес.
- PostgreSQL 17 деректері бөлек Docker volume-дарда сақталады. `docker compose down -v` volume-дарды өшіреді, сондықтан оны қолданбаңыз.

Тексеру пәрмендері:

```powershell
docker compose exec postgres_primary psql -U smarteye -d smarteye -c "SELECT client_addr,state,sync_state FROM pg_stat_replication;"
docker compose exec postgres_primary psql -U smarteye -d smarteye -c "SELECT pg_is_in_recovery();"
docker compose exec postgres_standby psql -U smarteye -d smarteye -c "SELECT pg_is_in_recovery(), current_setting('transaction_read_only');"
```

Күтілетіні: primary-де `pg_is_in_recovery=false`; `pg_stat_replication` ішінде `streaming`; standby-де `pg_is_in_recovery=true` және `transaction_read_only=on`.

### Lab 11 функционалдық қабылдау тізімі

| Тексеру | Әрекет | Күтілетін нәтиже |
| --- | --- | --- |
| Тіркелу және кіру | Жаңа клиент тіркеп, жүйеге кіріңіз | Құпиясөз hash түрінде сақталады; ашық пароль сақталмайды; пайдаланушы рөлін форма өзі таңдамайды. |
| Рөлдік рұқсат | `user` рөлімен admin API/бетін ашып көріңіз | Сервер сұрауды 403 қайтарады немесе кіруге бағыттайды. |
| Әкімшілік CRUD | Әкімші панелінде жазба жасап/өзгертіңіз | Өзгеріс primary-да жасалады, репликациядан кейін standby-да көрінеді. |
| Сауалнама | Өнім/қызмет, 1–5 баға, ниет және пікір жіберіңіз | Жауап пайдаланушымен және өніммен байланысып сақталады. |
| Валидация | Бос/қате енгізуді жіберіңіз | Түсінікті қате шығады, жарамсыз жазба сақталмайды. |
| Standby read-only | Тек оқу репликасына жазу әрекетін жасап көріңіз | PostgreSQL read-only қатесін береді; тек disposable тест дерегін пайдаланыңыз. |
| Қайта қосу | Контейнерлерді volume сақтап қайта қосыңыз | Пайдаланушылар мен жазбалар қалады. `down -v` қолданбаңыз. |

Сауалнама мен каталогтың ашық бөлігін standby-дан оқу қауіпсіз, егер сәл репликация кідірісіне рұқсат етілсе. Жаңа ғана өзгертілген профильді бірден растау сияқты read-after-write әрекетін primary-дан орындаңыз.

## Lab 12 · Nginx, HTTPS және екі web данасы

Lab 12 overlay негізгі дерекқор volume-дарын сақтап, сыртқы кіруді Nginx арқылы өткізеді. Nginx round-robin тәсілімен `web` пен `web_replica` арасында сұраныстарды бөледі, статикалық файлдарды өзі береді және HTTP-ті HTTPS-ке бағыттайды. API — бір сервис; екі frontend данасы API-ді екі еселемейді.

### Дайындау

`.env.lab12` бар болса, үстінен көшірмеңіз: ондағы өрістік шифрлау кілті сақталған деректерге әсер етуі мүмкін. Тек жаңа, бұрын іске қосылмаған ортада `.env.example` көшіріп, құпия мәндерді орнатыңыз. Егер контейнерлер/DB volume бұрыннан бар болып, `.env.lab12` жоқ болса, үлгі файлды соқыр көшіріп стекке қоспаңыз: бастапқы орта айнымалыларын қауіпсіз backup-тан қалпына келтіріңіз. Жұмыс істеп тұрған туннель URL-ін оқу үшін `.env` қажет емес:

```powershell
docker logs --tail=100 smarteye-cloudflared
.\scripts\get-tunnel-url.ps1
```

Тек таза ортада:

```powershell
Copy-Item .env.example .env.lab12
bash scripts/gen-certs.sh
```

Сертификат `nginx/certs/lab.local.crt` және жеке кілт `nginx/certs/lab.local.key` жолдарына жасалады. Сертификат self-signed; браузер сенім ескертуін көрсетуі мүмкін. Жеке кілт `.gitignore` ережелерімен Git-тен тыс қалады. SAN тексеру:

```powershell
openssl x509 -in nginx/certs/lab.local.crt -noout -subject -issuer -dates -ext subjectAltName
```

Administrator PowerShell-де `hosts` файлына бір рет қосыңыз:

```powershell
$hosts = "$env:SystemRoot\System32\drivers\etc\hosts"
if (-not (Select-String -Path $hosts -Pattern '^\s*127\.0\.0\.1\s+lab\.local(\s|$)' -Quiet)) {
  Add-Content -LiteralPath $hosts -Value "`r`n127.0.0.1 lab.local"
}
```

### Қосу және беттер

```powershell
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml config -q
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml up -d --build
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml ps
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec nginx nginx -t
```

- Негізгі сайт: `https://lab.local/`
- Каталог: `https://lab.local/catalog`
- Пайдаланушы порталы: `https://lab.local/app/`
- Клиент өтінімдері: `https://lab.local/find/`
- Кластер мониторы: `https://lab.local/lab/`
- API docs: `https://lab.local/api/docs`
- Nginx health: `https://lab.local/nginx-health`
- Теңестірілген web/API health: `https://lab.local/health`

Lab 12 режимінде API, web және PostgreSQL host порттары жабылады. Nginx тек `127.0.0.1:80` және `127.0.0.1:443` арқылы қолжетімді. Екі web данасы бірдей `SECRET_KEY` қолданады; прокси `X-Forwarded-Proto` пен `X-Forwarded-For` тақырыптарын береді. Session cookie `Secure`, `HttpOnly`, `SameSite=Lax` болады. Auth маршруттары rate limit-пен шектеледі; артық сұрау HTTP 429 алады.

Nginx `/assets/` және `/static/` файлдарын тікелей береді, 7 күн кэштейді. `/health` жауабында `status`, `instance`, `primary_recovery`, `standby_recovery` болады; `instance` екі frontend торабын айырады. HTTPS жауаптарында security headers, соның ішінде CSP, `X-Content-Type-Options`, `Referrer-Policy` және `Permissions-Policy` бар.

### Lab 12 тексеру және failover

PowerShell-де:

```powershell
./scripts/test-lab12.ps1
```

Қолмен:

```powershell
curl.exe -I --resolve lab.local:80:127.0.0.1 http://lab.local/
1..6 | ForEach-Object { curl.exe -k -sS --resolve lab.local:443:127.0.0.1 https://lab.local/health }
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec nginx tail -n 30 /var/log/nginx/access.log
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec postgres_primary psql -U smarteye -d smarteye -c "SELECT client_addr,state,sync_state FROM pg_stat_replication;"
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml exec postgres_standby psql -U smarteye -d smarteye -c "SELECT pg_is_in_recovery();"
```

HTTP сұрауы `301` және HTTPS `Location` қайтарады. `/health` қайталанғанда `web-primary-node` пен `web-replica-node` көрінуі керек.

Failover сценарийі: `docker compose ... stop web` орындап, `https://lab.local/health` ашыңыз; сайт `web_replica` арқылы жауап беруі керек. Сосын `docker compose ... start web` жасап, екі дананың да healthy күйіне келгенін тексеріңіз. Nginx бірінші сәтсіз upstream-ты анықтағанда қысқа кідіріс болуы мүмкін. Бұл web қабатының failover сынағы ғана, API немесе PostgreSQL primary failover емес.

## Lab 13 · жоба паспорты және Quick Tunnel

### Жоба паспорты

- UI: `/admin/project` → `/app/project-profile`; API: `/api/admin/project`.
- Backend `owner` рөлін тексереді: кірмеген пайдаланушыға `401`, рөлі сәйкес емес пайдаланушыға `403`.
- `project_profile` және `project_competitors` кестелері primary-да сақталып, WAL арқылы standby-ға тарайды.
- Өзгерістер `project.profile.update` аудит оқиғасымен жазылады.
- Нарық талдауында үш салыстыру баламасы бар: Verkada, Eagle Eye Cloud VMS және ZoneMinder.
- Қазіргі сұхбат саны `0/5`. Нақты сұхбат жасалмайынша оны аяқталған зерттеу деп көрсетпеңіз.

### TAM/SAM/SOM есебі

Қазіргі seed есепті көрсету үшін келесі сценарийлік мәндерді қолданады:

```text
Секторлық субъект саны = 718 146
Жылдық баға гипотезасы = 10 000 ₸/ай × 12 ай = 120 000 ₸/жыл

TAM = 718 146 × 120 000 ₸
    = 86 177 520 000 ₸/жыл
SAM = 86 177 520 000 ₸ × 15%
    = 12 926 628 000 ₸/жыл
SOM = 12 926 628 000 ₸ × 1%
    = 129 266 280 ₸/жыл
```

718 146 — ҚР Ұлттық статистика бюросының 2026-07-01 күнгі көтерме/бөлшек сауда, автомобиль/мотоцикл жөндеу салаларын біріктірген белсенді ШОБ көрсеткіші. Бұл жеке дүкен саны емес. Баға, SAM 15%, SOM 1% — тек гипотеза; сұхбат пен пилот нәтижесімен әлі расталмаған. Сегменттегі нақты дүкен саны мен төлеуге дайындықты зерттеп, есепті жаңартыңыз. [ҰСБ дерегі · 2026 жылғы 1 шілде](https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519975/).

Келесі зерттеу қадамы: кемінде 5 дүкен иесі/қызметкермен сұхбат, кемінде 3 пилотқа қызығушылықты растау, оқиғаны тіркеу мен зат қайтару уақытының медианасын өлшеу және қызметкер растаған жалған дабыл үлесін бақылау. Бұл нәтижелер әлі жиналмаған; оларды ойдан толтырмаңыз.

Нарық бетінде бөлек көрсетілген 2026-10-01 макро дерек — 1 978 975 жұмыс істеп тұрған ШОБ субъектісі және тіркелген ШОБ ішіндегі сауда/жөндеу саласының 36,2% үлесі. Бұл басқа күн мен өзге статистика; оны шілдедегі секторлық көрсеткішке қосуға немесе SmartEye TAM-ы деп көрсетуге болмайды. [ҰСБ дерегі · 2026 жылғы 1 қазан](https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519040/).

### Үш баламаны салыстыру

| Балама | Не ұсынады | Баға/қолжетімділік | SmartEye-ден айырмасы |
| --- | --- | --- | --- |
| Verkada | Бұлттық камера/VMS, бейне сақтау және AI талдауы | CD22 камерасы $799 USD MSRP; қосымша лицензия қажет. Қазақстандағы бағаны сатушыдан сұрау керек. | Камера/лицензияға бағытталған; жоғалған затты клиентке беру ағынын толық алмастырмайды. |
| Eagle Eye Cloud VMS | Бұлттық бейне басқару, іздеу және талдау | Standard жазылымына кіреді; жоғары нұсқалардың бағасын сатушыдан сұрау керек. | Табылған зат пен клиент өтінімін өңдеу үшін бөлек интеграция қажет болуы мүмкін. |
| ZoneMinder | Өз серверіне орнатылатын ашық кодты бейнебақылау | Бағдарлама лицензиясы тегін; сервер, сақтау және қызмет көрсету шығыны бар. | Икемді, бірақ дүкен операциясы мен клиент порталы дайын бірге берілмейді. |

Дереккөздер: [Verkada pricing](https://www.verkada.com/pricing/), [Eagle Eye Cloud VMS editions](https://www.een.com/product/vms-video-management-system/editions/), [ZoneMinder](https://zoneminder.com/). Баға/қолжетімділік өзгеруі мүмкін; Қазақстанға жеткізу мен қолдауды жеткізушіден растаңыз. Бұл өнімдер нарықтағы баламалар ретінде салыстырылған, толық функционалдық теңдік білдірмейді.

### Quick Tunnel дайындау

Егер Lab 12/13 контейнерлері бұрыннан жұмыс істеп тұрса, `.env.lab12` немесе `.env.lab13` жоқ болғаны белсенді Quick Tunnel-ді тексеруге кедергі емес. Алдымен осы компьютердегі Docker журналынан URL-ді алыңыз; бұл қадам Compose env файлын пайдаланбайды.

PowerShell-ді кез келген бумадан ашуға болады; алдымен репозиторий түбіріне өтіңіз. `scripts\...` жолы басқа ағымдағы бумадан табылмайды, ал PowerShell жергілікті скриптті іске қосу үшін `.\` префиксін қажет етеді:

```powershell
$projectRoot = 'C:\Users\ASUS\Downloads\smarteye-v2\smarteye-publish'
Set-Location $projectRoot
docker ps --filter "name=smarteye-cloudflared"
docker logs --tail=100 smarteye-cloudflared
.\scripts\get-tunnel-url.ps1
```

`.env.lab12` бар болғанымен `.env.lab13` жоқ, әрі Compose арқылы Lab 13 қызметтерін баптау қажет болса ғана `.env.lab13` жасаңыз. `.env.lab12` жоқ болса, бар volume-дары бар жобада оны `.env.example`-ден автоматты түрде алмастырмаңыз. Скрипт `.env.lab13` файлын жасап, `owner@smarteye.kz` аккаунтын және ұзын owner құпиясөзін баптайды. Құпиясөзді сол файлдан өзіңіз қараңыз; оны терминалға немесе GitHub-қа салмаңыз. Басқа email керек болса, жоба түбірінде орындаңыз:

```powershell
if ((Test-Path .\.env.lab12) -and -not (Test-Path .\.env.lab13)) {
  python .\scripts\setup_lab13.py --email you@example.com
  if ($LASTEXITCODE -ne 0) { throw 'Lab 13 environment setup failed.' }
}
```

Үш Compose файлын бірге қолданыңыз. Төмендегі Compose командалары `.env.lab13` бар кезде ғана орындалады. Алдымен бар контейнерлерді қарап, Compose конфигурациясын тексеріңіз. Жұмыс істеп тұрған стек үшін `up -d --build` қолданбаңыз; ол бірнеше сервисті қайта жасап/іске қосуы мүмкін.

```powershell
if (Test-Path .\.env.lab13) {
  $compose = @('--project-name','smarteye-v2','--project-directory',$projectRoot,
    '--env-file',(Join-Path $projectRoot '.env.lab13'),
    '-f',(Join-Path $projectRoot 'docker-compose.yml'),
    '-f',(Join-Path $projectRoot 'docker-compose.lab12.yml'),
    '-f',(Join-Path $projectRoot 'docker-compose.lab13.yml'))
  docker compose @compose config -q
  docker compose @compose ps -a
} else {
  Write-Warning '.env.lab13 жоқ. Қолданыстағы туннельді docker logs арқылы тексеріңіз; Compose командаларын орындамаңыз.'
}
.\scripts\get-tunnel-url.ps1
python .\scripts\get_tunnel_url.py
```

Тек стек мүлде іске қосылмаған болса және `ps -a` нәтижесі осы жобаға тиесілі екені расталса, бастапқыда барлық сервисті құру қажет болуы мүмкін: `docker compose @compose up -d --build`. Бұл команда дерекқорды да іске қосады; белсенді жобаның деректері мен volume-дарын сақтап, қажет болмаса қайта жасамаңыз.

Бұл желіде UDP/7844 арқылы QUIC байланысы өтпегендіктен, `cloudflared` Compose-та `--protocol http2` арқылы TCP/443 қолданады. URL-ды тек осы іске қосылған контейнердің журналынан алыңыз; Quick Tunnel қайта жасалғанда бұрынғы URL жарамсыз болып, жаңа URL беріледі. Журналда `Registered tunnel connection ... protocol=http2` көрінуі керек.

Журналдан `https://<кездейсоқ-атау>.trycloudflare.com` URL-ын алып, телефонның мобильді интернетінен ашыңыз. `lab.local` тек осы компьютердің hosts файлына арналған. Quick Tunnel URL-ы уақытша, әр іске қосқанда өзгеруі мүмкін; компьютер/туннель тоқтаса сайт жабылады. Сілтемені алған кез келген адам ашық беттерді көре алады.

Бұл жобада `/` әдейі негізгі жоғалған заттар landing page-ін көрсетеді; қызметтер сайты `/catalog` пен `/contacts` сияқты бөлек маршруттарда ашылады. Сондықтан доменнің түбірінде бұрыннан таныс landing көрінуі өздігінен Cloudflare қате екенін білдірмейді. `frontend/Dockerfile` түбірге `landing/index.html` орнатады, ал Nginx store беттерін `/catalog`, `/products`, `/login`, `/register`, `/survey`, `/contacts` маршруттарына бағыттайды.

#### Cloudflare Error 1033 шықса

Error 1033 — браузер сұрауы белсенді Quick Tunnel-ге жетпей тұрғанын білдіреді; ол өздігінен логин/пароль қатесі емес. Docker Desktop-тағы `cloudflared` контейнерінің жасыл күйі туннель URL-інің әлі жарамды екенін дәлелдемейді. Ең алдымен браузердегі ескі URL-ді емес, соңғы логта көрсетілген URL-ді қолданыңыз:

```powershell
docker ps --filter "name=smarteye-cloudflared"
docker logs --tail=100 smarteye-cloudflared
.\scripts\get-tunnel-url.ps1
```

Логтан `Your quick Tunnel has been created` жолындағы жаңа `https://...trycloudflare.com` атауын көшіріңіз. Quick Tunnel контейнері қайта жасалғанда атауы өзгеруі мүмкін. Жаңа URL әлі де 1033 берсе және логта тіркелген tunnel connection жоқ болса, тек осы қызметті қайта іске қосып, қайтадан жаңа URL алыңыз:

```powershell
docker restart smarteye-cloudflared
docker logs --tail=100 smarteye-cloudflared
.\scripts\get-tunnel-url.ps1
```

Бұл команда PostgreSQL, API, Nginx немесе web контейнерлерін қайта іске қоспайды. Қазіргі URL-мен tunnel health тексеруінен өткізіңіз:

```powershell
$url = 'https://<соңғы-логтағы-нақты-атау>.trycloudflare.com'
.\scripts\test-lab13.ps1 -Url $url
```

Тест `/health`, `/nginx-health`, static файл және қорғалған admin API-ді тексереді. Ол сәтті болған соң ғана сол жаңа URL-дің `/catalog` және `/login` беттерін ашыңыз. Егер `test-lab13.ps1` өтсе, бірақ кейін login API қатесі шықса, браузердегі нақты HTTP status пен `docker compose @compose logs --tail=100 api nginx` нәтижесін бөлек қараңыз. Бөгде Quick Tunnel URL-іне кірмеңіз; тек өзіңіз іске қосқан туннельді пайдаланыңыз.

Туннельді тексеріңіз:

```powershell
$url = 'https://<нақты-атау>.trycloudflare.com'
Invoke-RestMethod "$url/health"
Invoke-WebRequest "$url/nginx-health"
Invoke-WebRequest "$url/static/style.css"
Invoke-WebRequest "$url/api/admin/project" -SkipHttpErrorCheck
.\scripts\test-lab13.ps1 -Url $url
python scripts/check_tunnel.py $url
```

Күтілетіні: `/health` HTTP 200, `status=ok`, `primary_recovery=false`, `standby_recovery=true`; `/nginx-health` HTTP 200; static файл HTTP 200 және `X-Static-Served-By: nginx`; авторизациясыз project API HTTP 401/403.

### Қоғамдық режимдегі қауіпсіздік және шектеулер

- Туннель режимінде демо-рөл арқылы кіру маршруттары өшіріледі; төрт демо аккаунт өшіріліп, owner құпиясөзі ауыстырылады.
- Owner емес аккаунт `/api/admin/project` дерегіне кіре алмайды. `/admin/project` — қорғалған SPA беті; рұқсатты API сервер жағында тексереді.
- Туннельде камерадан ingest және демо WhatsApp тексеруі белсенді емес. Нақты камера/POS интеграциясы іске қосылмаған.
- Cookie `Secure` және `HttpOnly`; Nginx сыртқы HTTPS-тен келген сұрауға `X-Forwarded-Proto: https` береді.
- PostgreSQL мен API host port-тары жабық; origin `:8080` тек Docker желісінде.
- Quick Tunnel тұрақты uptime, hostname немесе SSE қолдауына кепіл бермейді; оқу көрсетіліміне ғана арналған. Өндіріс үшін тұрақты домен, сенімді hosting/Tunnel, backup, monitoring, access policy және secret rotation керек.

### Tunnel кезіндегі web failover және DB тексеру

Tunnel URL белсенді кезде екінші PowerShell терезесінде:

```powershell
docker compose @compose stop web
Invoke-RestMethod "$url/health"
docker compose @compose logs --tail=30 nginx
docker compose @compose start web
docker compose @compose ps
```

`web` тоқтағанда Nginx `web_replica` арқылы жауап беруі тиіс; кейін `web` қайта healthy болады. Бұл frontend failover ғана — API жалғыз сервис және primary автоматты ауыспайды.

```powershell
docker compose @compose exec postgres_primary psql -U smarteye -d smarteye -c "SELECT client_addr,state,sync_state FROM pg_stat_replication;"
docker compose @compose exec postgres_standby psql -U smarteye -d smarteye -c "SELECT pg_is_in_recovery(), current_setting('transaction_read_only');"
```

### Қорғауға арналған дәлелдер

1. `/admin/project`: проблема, аудитория, үш балама, есеп формулалары, сұхбат `0/5` белгісі.
2. Басты бет пен порталдың desktop және mobile скриншоттары.
3. `docker compose ps`, Nginx health, `/health`, static жауабы, cloudflared журналы мен уақытша URL.
4. Owner емес пайдаланушының 401/403 жауабы және owner-мен қорғалған бетке кіру.
5. `web` тоқтағанда tunnel арқылы келген жауап пен Nginx журналы; қайта іске қосылған соң healthy күйі.
6. PostgreSQL `streaming`, standby recovery/read-only сұрауы және `git log --oneline`.

## Lab 14 · HTTP security headers және Nginx шектеулері

Lab 14 қауіпсіздік конфигурациясы сыртқы Lab 12 Nginx overlay-іне қосылған. Пайдаланушының SecurityHeaders скриншоты мен браузер response-header тексерісі белсенді Quick Tunnel жауабында ішкі web Nginx-тің бұрынғы төрт тақырыбына сәйкес келетінін көрсетті; outer конфигурацияның іске қосылғаны не ескі екенін жергілікті Docker-ге кірмей нақтылау мүмкін болмады. Ортақ `nginx/security_headers.conf` web image-ке көшіріліп, `infra/nginx/default.conf` server және `/assets/` деңгейлерінде қосылады; сыртқы Nginx конфигурациясы файлды `:ro` режимінде mount етеді. Конфигурацияда HSTS, CSP, `nosniff`, frame protection, Referrer/Permissions Policy және COOP, екі Nginx деңгейінде `server_tokens off`, әр IP үшін `10r/s` rate limit, `burst=20`, `limit_conn=20` және HTTP 429 орнатылған.

Қолданба React inline styles (`style={{...}}`) қолданатындықтан, CSP-де `style-src 'self' 'unsafe-inline'` сақталады; оны алып тастау кейбір беттердің стилін бұзуы мүмкін. CSP OSM iframe-і мен сыртқы HTTPS суреттерін ғана рұқсат етеді. `/assets/` және `/static/` location-дарында жеке `add_header` болғандықтан, олар security header конфигін бөлек include етеді.

FastAPI middleware де кейбір security header-лерді қайтарады. Екі Nginx proxy upstream-тағы сол header-лерді `proxy_hide_header` арқылы алып тастап, ортақ саясатты бір рет қана шығарады; локал тест әр тақырыптың бір рет келуін және негізгі мәндерін тексереді. Browser-дегі `Server: cloudflare` — туннельдің Cloudflare edge header-і; `server_tokens off` origin-дегі Nginx версиясын жасырады, бірақ Cloudflare-дің мәнін өзгертпейді. `Server` мәнін қолдан жалған өзгертуге болмайды.

Үш Compose файлын қолданыңыз. Алдымен осы жобаның контейнер атауы, project label, port және volume-дары дұрыс екенін тексеріңіз. Жұмыс істеп тұрған контейнерлер үшін `.env.lab12`/`.env.lab13` жоқ болса, `.env.example` көшіріп дерекқорды іске қоспаңыз: бастапқы құпияларды қауіпсіз backup-тан қалпына келтірмейінше қайта deploy жасамаңыз.

```powershell
$compose = @('--project-name','smarteye-v2','--env-file','.env.lab13',
  '-f','docker-compose.yml','-f','docker-compose.lab12.yml','-f','docker-compose.lab13.yml')
docker compose @compose config -q
# The web Dockerfile runs nginx -t during image build before replacing running replicas.
docker compose @compose run --rm --no-deps nginx nginx -t
# Rebuild only the two web services; do not rebuild or restart PostgreSQL/API.
docker compose @compose up -d --no-deps --build web web_replica
docker compose @compose exec web nginx -t
docker compose @compose exec web_replica nginx -t
docker compose @compose exec nginx nginx -t
docker compose @compose ps
.\scripts\test-lab14.ps1 -Url 'https://lab.local'
```

Quick Tunnel-ді тек өзіңіздің `scripts/get-tunnel-url.ps1` нәтижесіндегі HTTPS URL-мен тексеріңіз. [SecurityHeaders](https://securityheaders.com/) сайтында URL-дің root мекенжайын бір рет сканерлеп, бастапқы және соңғы баға/Raw Headers/Missing Headers скриншоттарын сақтаңыз. Соңғы сканда HSTS және CSP көрінбесе, image қайта жасалғанын және браузердің кэшін тексеріп, `curl.exe -I $url` нәтижесін салыстырыңыз. `scripts/test-lab14.ps1` 80 сұранымды тек локал Nginx origin-іне жібереді, access log-тағы 429-ды және error log-тағы rate/connection шектеу себептерін бөлек тексереді; бөгде сайтқа жүктеме жібермеңіз. Quick Tunnel-де Nginx бірнеше клиентті cloudflared IP-і ретінде көруі мүмкін, сондықтан бұл шектеу клиент IP-сін production деңгейінде сәйкестендіру емес және жалпы DDoS қорғанысын алмастырмайды. Толтырылатын бастапқы/соңғы дәлелдер мен қорытынды үлгісі [docs/lab14-report.md](./docs/lab14-report.md) ішінде.

### Бағалау тармақтарының қазіргі мәртебесі

2026-12-03 күнгі SecurityHeaders скриншоты B нәтижесін және missing `Strict-Transport-Security` пен `Content-Security-Policy` тақырыптарын көрсетті. 2026-12-10 күнгі live тексеріс бастапқы Quick Tunnel орнына жаңартылған HTTPS origin-ді көрсетті: `/` және `/survey` HTTP 200 қайтарды, `/api/health` `postgres=true`; жауапта HSTS және CSP көрінді. Сондықтан бұрынғы B деңгейі live жүйеде орындалған соңғы түзетуге дейінгі дәлел болып қалады. Тек локал 80-сұранымдық rate/connection сынағы және SecurityHeaders скриншотының жаңа нәтижесі әлі толтырылады.

| Тармақ | Мәртебе | Қазір бар дәлел |
|---|---|---|
| Бастапқы аудит және дәлел | Ішінара | Қолданушының B скриншоты бар; түзетуге дейінгі response-та HSTS/CSP жоқ. Бастапқы `curl -I` және container state әлі керек |
| Security headers конфигурациясы | Source түзетілді, deploy тексерілмеді | Ортақ файл сыртқы proxy мен web image-де қосылады; build, `nginx -t`, және post-deploy response headers қажет |
| Rate және connection limit | Кодқа енгізілді, жұмыс істеуі дәлелденбеді | Ережелер бар; локал 80 сұраныс және `status=429` логы алынбаған |
| SecurityHeaders қайта тексеруі | Ішінара | Қолданушының scan-ы B; түзетуден кейінгі A/A+ нәтижесі мен скриншоты жоқ |
| GitHub commit және қорытынды | Ішінара | 4 сөйлемдік қорытынды есепте дайын; commit және push жасалмаған |

Сондықтан әзірге жұмысты толық орындалды немесе 100 баллға дайын деп көрсетуге болмайды. Автоматты локал тест URL қауіпсіздігі үшін тек `https://lab.local` мекенжайын қабылдайды. Толық мәртебе мен неден/қалай тексеру нұсқауы [Lab 14 есебінде](./docs/lab14-report.md) берілген.

## Қауіпсіздік және файлдарды басқару

- `.env`, `.env.lab12`, `.env.lab13`, парольдер, жеке TLS кілті, database dump/backup және клиент медиасын GitHub-қа қоспаңыз.
- `.gitignore` `.env*` (үлгі `.env.example`-ден бусад), `*.key`, `*.pem`, `*.p12`, SQLite дерегі, dump және build/cache файлдарын елемейді.
- Commit алдында `git status --short` қарап, stage-ке құпия файл түспегенін тексеріңіз.
- `nginx/certs/lab.local.key` тек жергілікті self-signed оқу сертификаты. Қазіргі файл ағашында жоқ; бұрынғы жарияланған commit тарихында қалуы мүмкін. Тарихты force-push арқылы қайта жазу бөлек үйлестіруді қажет етеді.
- Негізгі Compose порттары әдепкіде хостқа жарияланады. Қоғамдық демода Lab 12/13 overlay қолданған дұрыс.

## Тексеру құралдары

```text
scripts/test-lab12.ps1        Lab 12 HTTPS, health, balance және failover тексеруі
scripts/test-lab13.ps1        Quick Tunnel health, role API және static тексеруі
scripts/test-lab14.ps1        Security headers, 200/429 локал сынағы және қалпына келу тексеруі
scripts/check_tunnel.py       Tunnel endpoint тексеруі
scripts/smoke.sh              Linux/WSL smoke тексеруі
tests/                        API және project passport автоматтандырылған тесттері
```

Backend test тәуелділіктері `backend/requirements-dev.txt` ішінде. Тесттерді іске қосу мысалы:

```powershell
python -m pip install -r backend/requirements-dev.txt
python -m pytest
```

## GitHub-та сақтау

Репозиторий: [Men701/SMART-EYE](https://github.com/Men701/SMART-EYE) · `https://github.com/Men701/SMART-EYE.git`.

Қалыпты өзгерістерді жеке feature branch пен мазмұнды commit арқылы жариялаңыз:

```powershell
git switch -c feature/my-change
git status --short
git add <қажетті-файлдар>
git commit -m "docs: describe project setup"
git push -u origin feature/my-change
git log --oneline -5
```

Force-push қолданбаңыз. Қазіргі жергілікті жұмыс `main` тармағында болуы керек; push аяқталған соң GitHub `main` SHA-ін тексеріңіз.

## Бақылау сұрақтарына жауап

### Lab 11 · PostgreSQL primary/standby

1. **Неге тіркелу мен кіруді primary-да тексеру керек?** Жаңа тіркелгі немесе пароль өзгерісі standby-ға әлі жетпеген болуы мүмкін. Primary сол жазбаны бірден көреді және репликация кідірісінен болатын жалған қате кірісті болдырмайды.
2. **Hash пен шифрлаудың айырмасы?** Hash — біржақты тексеру үшін; парольді кері ашпай, енгізілген мәннің hash-ін салыстырады. Шифрлау кілтпен кері ашылады. Парольді hash түрінде сақтау керек, себебі DB оқылған жағдайда ашық пароль берілмейді.
3. **Standby-дан не оқуға болады және кідіріс қайда қауіпті?** Қоғамдық каталог/есеп секілді сәл ескірсе болатын деректер. Жаңа тіркелгі, логин, жаңа ғана жасалған/өзгертілген деректі бірден растау primary-дан оқылуы керек.
4. **Standby неге backup-ты алмастырмайды?** Primary-дағы қате жою не бүліну репликация арқылы standby-ға да тарайды; backup бөлек тарих пен қалпына келтіру нүктесін береді.
5. **Автоматты failover-ға не қосымша керек?** Primary health monitoring, көшбасшыны таңдау/quorum, promotion оркестрациясы, endpoint/DNS ауыстыру, split-brain қорғанысы және backup/restore жоспары.
6. **`/admin` рөлін қалай тексереді?** Әр admin API/route сервер жағында сессия мен рөлді тексереді; тек HTML батырмасын жасыру жеткіліксіз. Бұл жоба паспорт API-інде `owner` рөлі талап етіледі.

### Lab 12 · Nginx/HTTPS

1. **Неге web және DB порттарын жарияламаймыз?** Клиентке бір кіру нүктесін қалдырып, шабуыл бетін азайту үшін; сыртқы трафик TLS және Nginx proxy арқылы өтеді.
2. **Nginx static файлды неге өзі береді?** CSS/JS-ті Python API-ге жүктемей, тікелей береді және браузер кэшін қолданады.
3. **Балансировка қалай жүреді?** Nginx әдепкі round-robin қолданады; upstream қатесі/timeout кезінде екінші web-ке өтеді.
4. **Self-signed пен ресми сертификат айырмасы?** Self-signed оқу/localhost үшін; сыртқы production пайдаланушыға сенімді CA сертификаты және дұрыс домен қажет.

### Lab 13 · Quick Tunnel

1. **Quick Tunnel неге VPS орнына оқу демосына жарайды?** Компьютердегі Nginx-ке outbound туннель арқылы HTTPS URL береді; VPS, домен немесе қоғамдық IP қажет емес. URL уақытша, uptime кепілдігі жоқ.
2. **Неге PostgreSQL-ді туннель арқылы ашпаймыз?** Базаны интернеттен тікелей қолжетімді етпеу үшін; тек API ішкі Docker желісімен қосылады.
3. **Уақытша URL мен тұрақты доменнің айырмасы?** Quick Tunnel атауы кездейсоқ, сілтеме процесс тоқтаса өшеді және қайта бастағанда өзгеруі мүмкін. Тұрақты домен DNS/host конфигурациясын бекітіп, production hosting талап етеді.
4. **Бір web тоқтағанда сайт қалай жұмыс істейді?** Nginx екінші `web_replica`-ға бағыттайды; `max_fails`, `fail_timeout` және `proxy_next_upstream` істемейтін upstream-ты уақытша айналып өтеді. Бұл API/DB автоматты failover емес.

## Ресми сілтемелер

- [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
- [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/)
- [Docker Compose](https://docs.docker.com/compose/)
- [ҚР Ұлттық статистика бюросы · ШОБ, 2026-07-01](https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519975/)
- [ҚР Ұлттық статистика бюросы · ШОБ, 2026-10-01](https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519040/)
