# SmartEye

SmartEye — дүкендердегі жоғалған заттарды, қауіпсіздік оқиғаларын және клиент өтінімдерін бір жұмыс ағынында басқаруға арналған MVP. Қызметкер оқиғаны тіркейді, жауапты адам тексереді, затты сақтау мен клиентке қайтару барысы жазылады. Қазіргі жоба тірі камерадан автоматты AI анықтау жасамайды; оқиғаларды оператор тексереді. Жүзді тану қолданылмайды.

## Қазір не бар

- Оқиғалар мен аудит журналы бар қызметкер/әкімші порталы; рөлге қарай серверлік қолжетімділік.
- Оқиғаны тексеру, табылған заттар мен сақтау есебі, клиент өтінімдері, камера және қызметкерлер бөлімдері.
- Жоба паспорты: нарық деректері, үш балама, TAM/SAM/SOM сценарийі, сұхбат саны және MVP шешімі. `/admin/project` беті owner рөлімен қорғалған.
- FastAPI backend және React/Vite frontend; клиент пен әкімші сұраулары API арқылы өңделеді.
- PostgreSQL primary-ға өзгерістер жазылады, оқу сұраулары standby-ға бағытталады; WAL streaming қолданылады.
- Lab 12 overlay: Nginx HTTPS/reverse proxy, екі frontend данасы, round-robin және failover тексеруі.
- Lab 13 overlay: Cloudflare Quick Tunnel арқылы уақытша HTTPS URL. URL туннель іске қосылғанда ғана қолжетімді.

## Архитектура

```text
Браузер
  └─ Nginx → web / web_replica (React/Vite статикасы)
                 └─ API (FastAPI)
                      ├─ жазу, кіру, әкімшілік өзгеріс → PostgreSQL primary
                      └─ каталог және есеп оқу → PostgreSQL standby
                                                     ↑ WAL streaming

Quick Tunnel (қосымша) → Nginx ішкі :8080
```

Негізгі Compose оқу режимінде API, web және PostgreSQL порты хостқа жарияланады. Бұл режимді тек сенімді жергілікті ортада қолданыңыз. Lab 12 overlay API, web және PostgreSQL хост порттарын жабады да, Nginx-тің 80/443 порттарын localhost интерфейсіне ғана шығарады. Lab 13 overlay Quick Tunnel-ді Nginx-тің ішкі 8080 портына қосады; 8080 хостқа жарияланбайды.

## Қажетті құралдар

- Docker Desktop және Docker Compose v2.
- Lab 12/13 үшін OpenSSL; Windows-та Git Bash немесе WSL.
- Lab 13 сыртқы көрсетілім үшін белсенді интернет байланысы.

## Жылдам іске қосу

Репозиторий түбірінде PowerShell:

```powershell
Copy-Item .env.example .env
```

`.env` ішіндегі әдепкі құпияларды жергілікті жұмысқа дейін ауыстырыңыз. Бұл үлгі өндірістік құпияларды қамтымайды; `.env` Git-ке салынбауы керек.

```powershell
docker compose config
docker compose up -d --build
docker compose ps
```

Әдепкі локальді режимдегі негізгі беттер:

- Басты бет: http://localhost:8082/
- Қызметтер каталогы: http://localhost:8082/catalog
- Қызметкер/әкімші порталы: http://localhost:8082/app/
- Клиент өтінімдері: http://localhost:8082/find/
- Репликация мониторы: http://localhost:8082/lab/
- API құжаттамасы: http://localhost:8000/api/docs
- API күйі: http://localhost:8000/api/health

Демо тіркелгілер іске қосу кезінде seed арқылы дайындалады. Құпиясөздерді ортақтаспаңыз және жария ортаға шығар алдында `.env` мәндерін ауыстырыңыз. Клиент тіркелгенде рөлді өзі таңдай алмайды.

## HTTPS және web кластері · Lab 12

Толық нұсқаулық [README.LAB12.md](README.LAB12.md) ішінде. Бұл overlay PostgreSQL томдарын сақтайды, екі frontend данасын іске қосады және Nginx арқылы `https://lab.local` мекенжайын береді. Қажет болар алдында `lab.local` hosts жазбасын және жергілікті self-signed сертификатты дайындаңыз.

Негізгі пәрмендер:

```powershell
Copy-Item .env.example .env.lab12   # тек файл жоқ кезде
bash scripts/gen-certs.sh
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml config -q
docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml up -d --build
```

Тексеру: `https://lab.local/health`, `https://lab.local/nginx-health`, `/lab/` және README.LAB12.md ішіндегі `scripts/test-lab12.ps1` сценарийі.

## Уақытша интернет сілтемесі · Lab 13

Толық нұсқаулық [README.LAB13.md](README.LAB13.md) ішінде. PowerShell-де жобаның түбірінен:

```powershell
python scripts/setup_lab13.py
$compose = @('--env-file','.env.lab13','-f','docker-compose.yml','-f','docker-compose.lab12.yml','-f','docker-compose.lab13.yml')
docker compose @compose config -q
docker compose @compose up -d --build
docker compose @compose logs cloudflared --tail=50
python scripts/get_tunnel_url.py
```

Setup скрипті `.env.lab13` файлын жасап, owner құпиясөзін сонда сақтайды. URL-ді `cloudflared` журналынан немесе URL алу скриптінен қараңыз. Quick Tunnel домен, аккаунт, VPS талап етпейді, бірақ URL уақытша: процесс не компьютер тоқтаса сайт жабылады, келесі іске қосқанда URL өзгеруі мүмкін. Сілтемесі бар адам сайтты аша алады; әкімші API owner рөлімен қорғалған. Құпия дерек не нақты клиент видеосын демоға қоспаңыз.

## Жоба паспорты және нарық есебі

Жоба паспорты `/admin/project` арқылы ашылады; экран SPA ішіндегі `/app/project-profile` бағытына апарады. Деректер `project_profile` және `project_competitors` кестелерінде primary базасына жазылады, өзгерістер аудитке тіркеледі. Интервью саны қазір `0/5`; оны тек нақты сұхбаттардан кейін өзгертіңіз.

Қазіргі seed-дегі TAM/SAM/SOM мәндері — тексерілген сатылым болжамы емес, енгізу үлгісіндегі сценарий:

```text
TAM = 718 146 кең секторлық субъект × 120 000 ₸/жыл
    = 86 177 520 000 ₸/жыл
SAM = TAM × 15% жорамал
    = 12 926 628 000 ₸/жыл
SOM = SAM × 1% жорамал
    = 129 266 280 ₸/жыл
```

718 146 саны көтерме/бөлшек сауда мен автокөлік/мотоцикл жөндеу секторын бірге қамтитын ШОБ санаты; ол жеке дүкен саны емес. 120 000 ₸ жылдық баға гипотезасы, 15% қамту және 1% үлес тек есептік болжам. Кемінде бес пайдаланушымен сұхбат және дүкен санының жарамды дереккөзі алынғанша бұл сандарды нарық көлемінің дәлелі деп түсіндірмеңіз. Бастапқы мәндер [ҚР Ұлттық статистика бюросының 2026 жылғы 1 шілдедегі есебіне](https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519975/) сүйенеді; бәсекелестер мен шектеулер README.LAB13.md ішінде берілген.

## Тексеру

```powershell
docker compose ps
docker compose exec postgres_primary psql -U smarteye -d smarteye -c "SELECT client_addr,state,sync_state FROM pg_stat_replication;"
docker compose exec postgres_standby psql -U smarteye -d smarteye -c "SELECT pg_is_in_recovery(), current_setting('transaction_read_only');"
```

Frontend/API регрессия тесттері `tests/` ішінде; backend тест тәуелділіктері `backend/requirements-dev.txt` файлында. Lab 12 және Lab 13 арнайы smoke/failover нұсқаулары өз README файлдарында. `docker compose down -v` дерекқор томдарын өшіреді, сондықтан қолданбаңыз.

## Репозиторий құрылымы

```text
backend/                  FastAPI, дерекқор, рөлдер және API маршруттары
frontend/                 React/Vite беттері және статикалық ресурстар
db/                       PostgreSQL инициализациясы, standby және қосымша SQL
nginx/                    HTTPS reverse proxy және web load balancer
infra/nginx/              Әдепкі режимдегі frontend Nginx конфигурациясы
scripts/                  Сертификат, туннель, setup және тексеру скрипттері
tests/                    API, қауіпсіздік, workflow және паспорт тесттері
docs/screens/              Зертханалық есепке арналған скриншот/дәлелдер
docker-compose*.yml        Негізгі конфигурация және Lab 12/13 overlay-лері
README.LAB12.md            HTTPS, кластер, failover нұсқаулығы
README.LAB13.md            Жоба паспорты және Quick Tunnel нұсқаулығы
```

Скриншоттар есепке арналған, ал бірнеше shell/PowerShell скрипттері Windows пен Linux/WSL-ді қолдайды; олар іске қосу файлын алмастырмайды. Репозиторийде қолданбаға қажет емес генерацияланған `node_modules`, `dist`, database dump немесе жеке TLS кілті болмауы керек.

## Репозиторий

[Men701/SMART-EYE](https://github.com/Men701/SMART-EYE) · Clone: `https://github.com/Men701/SMART-EYE.git`.

## Деректерді сақтау туралы

Compose PostgreSQL 17 қолданады. Бұрынғы деректер томдары сақталады; `docker compose down -v` оларды жояды. Томдарды жоймаңыз. Реплика асинхронды standby, ол сақтық көшірме не автоматты failover жүйесін алмастырмайды.
