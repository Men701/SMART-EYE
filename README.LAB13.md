# SmartEye · Зертханалық жұмыс 13

Бұл кезең Lab 12-дегі Nginx, екі web frontend данасын және PostgreSQL primary/standby деректерін сақтайды. Туннель жеке `docker-compose.lab13.yml` overlay-іне қосылады. Дерекқор volume-дарына қол тимейді; `docker compose down -v` пәрменін қолданбаңыз.

## Архитектура

```text
Клиент браузері
    │ HTTPS, уақытша trycloudflare.com URL
    ▼
cloudflared контейнері
    │ Docker желісінде HTTP :8080; хостқа жарияланбаған
    ▼
Nginx :8080  ── /static және /assets файлдарын тікелей береді
    │ round robin
    ├── web
    └── web_replica
          │ /api сұраулары
          ▼
        FastAPI
          ├── INSERT/UPDATE/DELETE ──► PostgreSQL primary
          └── ашық оқу              ──► PostgreSQL standby
                                         ▲
                         WAL streaming ─┘
```

Бұл репозиторий Flask емес: онда FastAPI API контейнері және React/Vite frontend бар. Сондықтан Nginx екі frontend данасын теңгереді, ал `/health` сол жауап берген frontend торабын және дерекқор рөлдерін көрсетеді. API осы Compose конфигурациясында бөлек бір сервис ретінде қалады; екі frontend данасы API-ді екі еселемейді.

## Жоба паспорты және нарық талдауы

- Бет: `/admin/project`; ол `/app/project-profile` панеліне бағыттайды. Оқу/өзгерту API-і: `/api/admin/project`.
- Қолжетімділік: серверде тек `owner` рөлі тексеріледі. Қонаққа `401`, өзге рөлге `403` қайтарылады.
- Деректер: `project_profile` және `project_competitors` кестелері. API іске қосылғанда SQLAlchemy моделінен primary базасына кестелер жасалады; WAL оларды standby-ға жеткізеді.
- Өзгерістер primary-ға жазылып, `project.profile.update` оқиғасы аудит журналына тіркеледі.
- Үш салыстыру нұсқасы: Verkada, Eagle Eye Cloud VMS және ZoneMinder. Әрқайсысында мүмкіндігі, баға/лицензиясы, Қазақстанда қолжетімділікті тексеру шарты, күші, шектеуі және ресми дереккөз URL-і бар.
- TAM/SAM/SOM формуласы: `TAM = мақсатты ұйым саны × жылдық баға`; `SAM = TAM × қамту үлесі`; `SOM = SAM × бастапқы нарық үлесі`. Қазіргі seed есепті көрсету үшін 718 146 кең секторлық субъект, 120 000 ₸/жыл баға, 15% SAM және 1% SOM жорамалын енгізеді. Нәтижесі: TAM = 86 177 520 000 ₸/жыл; SAM = 12 926 628 000 ₸/жыл; SOM = 129 266 280 ₸/жыл. Бұлар расталған дүкен саны немесе сатылым болжамы емес: 718 146 көрсеткіші көтерме сауда мен автокөлік/мотоцикл жөндеуін де қамтиды, ал баға мен үлестер тек сценарийлік жорамал. Нарық бетінде дереккөз бен есептеу әдісін осы шектеулермен бірге көрсетіңіз.
- Сұхбат қорытындысында әзірше 0 сұхбат бар екені және кемінде 5 сұхбат өткізу керектігі ашық белгіленген. Бастапқы `BUILD` — тек бір дүкендегі бақыланатын жұмыс үдерісінің пилоты жөніндегі гипотеза; бұл нарық сұранысының дәлелі емес.

Нарық бетіне енгізілген бөлек макро көрсеткіш: ҚР Ұлттық статистика бюросы 2026 жылғы 1 қазанда 1 978 975 жұмыс істеп тұрған ШОБ субъектісін жариялайды; сауда, автокөлік және мотоцикл жөндеу саласының 36,2% үлесі тіркелген ШОБ жіктемесіне қатысты. Бұл басқа күн мен басқа көрсеткіш. Оны шілдедегі 718 146 секторлық санымен араластырмаңыз және 36,2%-ды белсенді субъект санына көбейтіп SmartEye-дің TAM-ы деп көрсетпеңіз. Беттің `TAM/SAM/SOM бастапқы дереккөзі` өрісіне бөлшек сауда дүкендерінің нақтырақ дерегі табылған соң дереккөз бен жылын енгізіңіз.

### Баламаларды салыстырудың қысқаша нұсқасы

| Балама | Функциясы | Баға/қолжетімділік | SmartEye-ден айырмасы |
| --- | --- | --- | --- |
| Verkada | Бұлттық камера/VMS және AI талдауы | Ресми тізімде CD22 $799 USD MSRP; қосымша лицензия керек. Жергілікті баға мен жеткізуді сатушыдан тексеру қажет. | Камераға/лицензияға бағытталған; клиенттің жоғалған затты талап ету және беру үдерісін толық алмастырмайды. |
| Eagle Eye Cloud VMS | Бұлттық бейне басқару, іздеу және талдау | Standard жазылымға кіреді; жоғары деңгей бағасы сатушыдан сұратылады. Қазақстандағы сату/қолдауын нақтылау керек. | Негізгісі — VMS; табылған зат пен клиент өтінімі ағынын бөлек интеграциялау қажет болуы мүмкін. |
| ZoneMinder | Өз серверіне орнатылатын ашық кодты бейнебақылау | Бағдарлама лицензиясы тегін; сервер, сақтау және сүйемелдеу шығыны қалады. | Икемді, бірақ дүкен операциясы мен клиент порталы дайын бірге берілмейді. |

Дереккөздер: [ҚР Ұлттық статистика бюросы](https://stat.gov.kz/en/industries/businessstatistics/stat-org/publications/519040/), [Verkada баға каталогы](https://www.verkada.com/pricing/), [Eagle Eye Cloud VMS шығарылымдары](https://www.een.com/product/vms-video-management-system/editions/), [ZoneMinder](https://zoneminder.com/). Бағалар мен қолжетімділік 2026-11-26 күні тексерілген ашық беттерге сүйенеді; Қазақстанға жеткізу/қолдау осы беттерден расталмайды.

## Уақытша HTTPS туннелін дайындау

Алдымен Lab 12 жергілікті ортасы дайын болуы және `.env.lab12` нақты қолданылатын құпияларды қамтуы керек. Орнату скрипті сол файлды `.env.lab13` деп көшіреді де, бөлек ұзын әкімші құпиясөзін жасайды. Екі файл да `.gitignore` ішінде; олардың мазмұнын чатқа немесе GitHub-қа жібермеңіз.

PowerShell-де алдымен жобаның нақты бумасына өтіңіз. Командаларды `C:\Users\ASUS` бумасынан орындамаңыз: `.env.lab13` пен `scripts` осы жобаның ішінде орналасқан.

```powershell
Set-Location 'C:\Users\ASUS\Downloads\smarteye-v2\smarteye'
python scripts\setup_lab13.py
```

Скрипт әкімші email-ін `owner@smarteye.kz` қылады. Құпиясөзді `.env.lab13` ішінен өзіңіз оқып, уақытша сақтаңыз. Егер басқа email керек болса:

```powershell
python scripts\setup_lab13.py --email you@example.com
```

Қауіпсіз кездейсоқ құпиясөз `.env.lab13` ішінде сақталады; көмекші оны терминалға шығармайды.

Compose үш файлды бірге оқиды. Бұл Lab 12 жергілікті overlay-ін өздігінен туннель қоспай сақтайды. `--env-file` жолы да ағымдағы жобын бумасына қатысты оқылады:

```powershell
$compose = @('--env-file','.env.lab13','-f','docker-compose.yml','-f','docker-compose.lab12.yml','-f','docker-compose.lab13.yml')
docker compose @compose config -q
docker compose @compose up -d --build
docker compose @compose ps
docker compose @compose exec nginx nginx -t
docker compose @compose logs cloudflared --tail=50
scripts\get-tunnel-url.ps1
python scripts\get_tunnel_url.py
```

Журналдан `https://<кездейсоқ-атау>.trycloudflare.com` URL-ын алып, телефонның мобильді интернетінен ашыңыз. `https://lab.local` сыртқы құрылғыдан ашылмайды, өйткені ол тек сіздің компьютеріңіздің `hosts` файлына арналған.

Бастапқы тексеру:

```powershell
$url = 'https://<нақты-атау>.trycloudflare.com'
Invoke-RestMethod "$url/health"
Invoke-WebRequest "$url/nginx-health"
Invoke-WebRequest "$url/static/style.css"
Invoke-WebRequest "$url/admin/project" -SkipHttpErrorCheck
scripts\test-lab13.ps1 -Url $url
python scripts\check_tunnel.py $url
```

Күтілетіні: `/health` — HTTP 200, `status=ok`, `primary_recovery=false`, `standby_recovery=true`; Nginx health — HTTP 200; static CSS — HTTP 200 және `X-Static-Served-By: nginx`. Quick Tunnel сыртқы жауаптағы `Server` тақырыбын `cloudflare` деп өзгерте алады, сондықтан арнайы origin тақырыбы Nginx статиканы бергенін тексереді. Жергілікті `https://lab.local/static/style.css` сұрауында `Server: nginx` бөлек тексеріледі. Авторизациясыз жоба API-і — `401` не `403`; `/admin/project` әкімші SPA-сына бағыттайды. Әкімші email-пен кіріп, паспортты қарайды. `owner` емес рөл `/api/admin/project`-ке кіре алмайды.

### Failover

Туннель URL-ы белсенді кезде басқа PowerShell терезесінде:

```powershell
docker compose @compose stop web
Invoke-RestMethod "$url/health"
docker compose @compose logs --tail=30 nginx
docker compose @compose start web
docker compose @compose ps
```

`web` тоқтағанда Nginx екінші frontend `web_replica` арқылы жауап беруі керек. Бірінші сұраныста Nginx істемей тұрған торапты белгілегенше қысқа кідіріс болуы мүмкін. Сынақтан соң `web` қайта `healthy` күйіне келгенін тексеріңіз. Бұл — frontend failover сынағы; жалғыз API сервисінің немесе PostgreSQL primary-дің автоматты failover-ы емес.

Базаны және репликацияны тексеру:

```powershell
docker compose @compose exec postgres_primary psql -U smarteye -d smarteye -c "SELECT client_addr,state,sync_state FROM pg_stat_replication;"
docker compose @compose exec postgres_standby psql -U smarteye -d smarteye -c "SELECT pg_is_in_recovery(), current_setting('transaction_read_only');"
```

Күтілетіні: primary жағында `streaming`; standby-де `pg_is_in_recovery=t` және `transaction_read_only=on`. Порттар тек Nginx-те қалады: 80/443 — localhost үшін, ал 8080 — Docker желісіндегі туннель origin-і. PostgreSQL, API және web host порттарына шығарылмайды.

## Қоғамдық режим және қауіпсіздік

- Қоғамдық overlay `PUBLIC_TUNNEL_ENABLED=1` қояды және `/api/auth/demo-login`, `/api/auth/accounts` маршруттарын 404 етеді. Кіру бетінде төрт демо-рөл көрінеді, бірақ Quick Tunnel-де олардың батырмалары сөндірілген.
- Төрт рөлді жұмыс істейтін демо ретінде тек жергілікті Lab 12 ортасында қолданыңыз: `docker compose --project-name smarteye-v2 --env-file .env.lab12 -f docker-compose.yml -f docker-compose.lab12.yml up -d --build`. Жергілікті API осы төрт демо аккаунтын startup кезінде қалпына келтіреді. Рөлді басқанда email мен пароль формаға толады; содан кейін кәдімгі «Кіру» батырмасын басыңыз. Демо кіруді интернетке ашпаңыз.
- Туннель іске қосылған сайын `ADMIN_PASSWORD` арқылы owner құпиясөзі жаңартылады және ескі owner сессиялары жойылады. Демо owner/manager/cashier/guard аккаунттары өшіріледі.
- Демо WhatsApp баталгаажуулалт және камерадан оқиға енгізетін `/api/events/ingest` туннель режимінде өшіріледі. Нақты камера/POS интеграциясы іске қосылмаған.
- Cookie `Secure` және `HttpOnly`; сыртқы HTTPS аяқталуы Cloudflare-де, Nginx origin-ге `X-Forwarded-Proto: https` жібереді.
- `.env.lab13`, `.env.lab12`, TLS private key, database dump және local SQLite файлдарын жарияламаңыз. `.gitignore` бұл файлдарды қоспайды; commit алдында `git status --ignored` және `git status` қараңыз.
- Quick Tunnel — тек оқу демонстрациясы. URL-ды алған кез келген адам ашуы мүмкін; компьютерді/туннельді тоқтатсаңыз, URL өшеді. Ол тұрақты uptime бермейді, бір туннельде 200-ге дейін бір мезеттегі сұрау шектеуі бар және SSE қолдамайды.
- Өндірістік орналастыруға домені бар тұрақты Cloudflare Tunnel немесе сенімді хостинг, қолжетімділік саясаты, резервтік көшіру, мониторинг және құпияларды жоспарлы ауыстыру керек.

## GitHub commit жоспары

Сезімтал файлдарды қоспай, бөлек логикалық өзгерістер жасаңыз:

```powershell
git switch -c feature/lab13-complete
git add backend/app/models.py backend/app/project_seed.py backend/app/routers/project.py backend/app/schemas.py backend/app/main.py frontend/src/admin/pages/ProjectPassport.tsx frontend/src/admin/main.tsx frontend/src/shared/i18n.ts infra/nginx/default.conf tests/test_project_profile.py
git commit -m "feat: add owner-only project passport"
git add docker-compose.lab13.yml nginx/nginx.conf backend/app/config.py backend/app/routers/auth.py backend/app/routers/events.py frontend/src/admin/pages/Login.tsx frontend/src/lab/main.tsx frontend/Dockerfile
git commit -m "feat: add protected Cloudflare quick tunnel"
git add README.md README.LAB13.md scripts/copy-static-assets.sh scripts/setup-lab13.ps1 scripts/get-tunnel-url.ps1 scripts/test-lab13.ps1 .gitignore
git commit -m "docs: document Lab 13 public preview"
git log --oneline -3
git push -u origin feature/lab13-complete
```

Алғашқы commit тарихын `git log --oneline` арқылы көрсетіңіз. Force push қолданбаңыз. Репозиторийде бұрыннан бөлек remote тарихы болса, оны сақтап біріктіру керек. Push-тен бұрын private key, `.env*`, `*.db`, `*.dump`, `*.backup` және жүктелген медиа stage болмағанын тексеріңіз.

## Есеп үшін дәлелдер

1. `/admin/project` бетінен жоба мәселесі, сегмент гипотезасы, үш балама және TAM/SAM/SOM есептеу өрістерінің скриншоты.
2. Интервью саны 0 болса, оны аяқталған зерттеу ретінде көрсетпеңіз; нақты 5 сұхбаттан кейін қорытындыны өзгертіңіз.
3. Desktop және mobile браузердегі басты бет пен клиент порталын түсіріңіз.
4. `docker compose ps`, cloudflared журналынан уақытша URL, `/health`, `/nginx-health`, `/static/style.css` жауаптары.
5. Owner емес рөлдің 403 жауабы және owner сессиясымен беттің ашылуы.
6. `web` тоқтағандағы URL жауабы мен Nginx upstream журналы; кейін `web` healthy болғаны.
7. PostgreSQL streaming/read-only нәтижесі, `git log --oneline` және репозиторий сілтемесі.

## Бақылау сұрақтарына жауап

1. **Quick Tunnel неге VPS орнына оқу демосына жарайды?** Ол Cloudflare outbound туннелі арқылы компьютердегі Nginx-ке уақытша HTTPS URL береді; VPS, домен, аккаунт не қоғамдық IP қажет емес. Бірақ uptime кепілдігі және тұрақты hostname жоқ.
2. **PostgreSQL портын неге жарияламаймыз?** Дерекқорды интернеттен тікелей қолжетімді етпеу үшін. Тек web/API ішкі Docker желісімен қосылады; сыртқы жол Nginx арқылы өтеді.
3. **Уақытша URL мен тұрақты доменнің айырмасы?** Quick Tunnel hostname-ы кездейсоқ және әр іске қосқанда өзгереді; процесс тоқтаса link өшеді. Тұрақты доменді DNS пен конфигурация арқылы бекітіп, production Tunnel/hosting қолдану керек.
4. **Бір web тоқтағанда Nginx қалай жалғастырады?** `web_cluster` round-robin екі репликаны қолданады; upstream қате/timeout болса келесі серверге өтеді, сәтсіз серверді `max_fails`/`fail_timeout` уақытша айналып өтеді. Бұл тек web қабатының ақауына көмектеседі.

## Ресми нұсқаулықтар

- [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
- [Cloudflare Tunnel бастау](https://developers.cloudflare.com/tunnel/get-started/)
- [Docker Compose құжаттамасы](https://docs.docker.com/compose/)
