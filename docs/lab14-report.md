# Зертханалық жұмыс 14 — HTTP тақырыптары және сұраныс шектеулері

Күні: 2026-12-03
Жоба: SmartEye Lab 12/13 (`docker-compose.lab12.yml` және `docker-compose.lab13.yml`)

## Бастапқы күй

Қолданушының 2026-12-03 14:26 UTC уақытындағы SecurityHeaders скриншоты — осы түзетуге дейінгі нақты сыртқы жауаптың дәлелі. Ол міндетті түрде ең алғашқы, өзгеріске дейінгі baseline емес; `curl` raw header нәтижесі жоқ.

| Бақылау | Бастапқы тіркелім |
|---|---|
| SecurityHeaders нәтижесі | B; скриншотта `Permissions-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options` бар; HSTS пен CSP жоқ |
| Root жауабы | Browser response-та да HSTS және CSP жоқ; HTTP status 200 |
| Себептің дәлелі | `infra/nginx/default.conf` төрт header-ді ғана береді, ал жария жауаптағы header тізімі соған сәйкес. Белсенді туннельдің нақты upstream-ы/Docker конфигурациясы тексерілмегендіктен, inner Nginx тікелей қолданылды ма әлде outer Nginx конфигурациясы ескі ме — нақты расталмады |
| Түзету | Ортақ `nginx/security_headers.conf` web image-ке көшіріліп, ішкі Nginx server және `/assets/` location деңгейінде қосылды; build кезінде `nginx -t` іске қосылады. Бұл source түзетуі, әлі іске қосылғаны дәлелденбеген |

Бастапқы сыртқы баға мен нақты `Missing Headers` тізімін ойдан шығармаңыз. Есепке бастапқы тексеруден алынған SecurityHeaders скриншотын және сол сәттегі Quick Tunnel URL-ін тіркеңіз.

## Қазіргі жария жауап

2026-12-03 күнгі бір ғана read-only browser `HEAD` сұрауы root үшін HTTP 200 қайтарды. Жауапта `Permissions-Policy`, `Referrer-Policy`, `X-Content-Type-Options` бар; `X-Frame-Options` мәні `SAMEORIGIN`. `Strict-Transport-Security` пен `Content-Security-Policy` әлі жоқ. `Server: cloudflare` — Quick Tunnel-дің Cloudflare edge header-і; бұл origin Nginx-тегі `server_tokens off` күйін көрсетпейді. Қазіргі тірі жүйе өзгертілген image-пен әлі жаңартылмаған.

Қолданушының 2026-12-03 14:54:51 UTC SecurityHeaders скриншоты да **B** бағасын көрсетті: HTTP/2 200, HSTS және CSP missing, қалған төрт көрсетілген тақырып бар. `Server: cloudflare` қосымша ақпарат бөлімінде көрсетіледі, ол missing header емес және origin Nginx конфигурациясымен өзгертілмейді. Скриншот source түзетулерінің live жүйеге әлі жетпегенін растайды.

## Қосылған конфигурация

- `nginx/security_headers.conf` HSTS, CSP, `nosniff`, frame қорғанысы, Referrer Policy, Permissions Policy және COOP тақырыптарын анықтайды. Сыртқы Lab 14 Nginx файлды `:ro` mount етеді; frontend Dockerfile сол файлды ішкі web Nginx image-іне көшіреді.
- CSP сыртқы HTTPS өнім суреттеріне және `https://www.openstreetmap.org` iframe-іне рұқсат береді; `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'` және `upgrade-insecure-requests` шектеулерін қосады.
- Бұл UI React-те көптеген `style={{...}}` inline стильдерін қолданады. Оларды бұзбау үшін CSP-де `style-src 'self' 'unsafe-inline'` қалдырылды. Бұл қауіпсіздік пен қолданыстағы UI арасындағы саналы компромисс; мінсіз CSP үшін inline стильдерді CSS кластарымен алмастыру қажет.
- `server_tokens off` сақталған. `$binary_remote_addr` үшін ортақ шектеу — секундына 10 сұраныс, burst 20 және 20 қатар қосылым. Артық шектеу HTTP 429 қайтарады. Бұрынғы login/register шектеуі де сақталған.
- Қауіпсіздік тақырыптары сыртқы 443/8080 server блоктарына және ішкі web Nginx server/`/assets/` блоктарына қосылған. Public URL қайта сканерленбейінше бұл түзету deployed деп есептелмейді.
- Internal және external Nginx proxy upstream-тан келген бірдей қауіпсіздік тақырыптарын `proxy_hide_header` арқылы алып тастап, ортақ саясатты бір рет шығарады. Бұл FastAPI middleware-ден келген `X-Frame-Options: SAMEORIGIN` сияқты header-лердің `DENY`-мен қатар қайталануын болдырмауға арналған. Тест header барын ғана емес, оның бір рет шыққанын және белгіленген негізгі мәнін де тексереді.
- `server_tokens off` екі Nginx деңгейінде болады. Ол origin-дегі Nginx версиясын жасырады, бірақ браузердегі `Server: cloudflare` мәнін өзгерте алмайды: оны Cloudflare edge береді. Бұл қосымша ақпарат; `Server` мәнін жалған етіп өзгертуге болмайды.

Quick Tunnel кезінде Nginx клиенттің нақты IP-сін емес, көбіне cloudflared контейнерінің мекенжайын көруі мүмкін. Сондықтан оқу стендінде бірнеше клиент бір ортақ лимитті бөлісуі ықтимал. Бұл жүктемелік DDoS қорғанысы емес; production жүйеде тек сенімді proxy-лерді орнатып, Cloudflare WAF/CDN және инфрақұрылымдық DDoS қорғанысын қолдану керек.

## Қайта орындалатын тексеріс

Lab 12/13 контейнерлері жұмыс істеп тұрған кезде, репозиторий түбірінен PowerShell-де:

`.env.lab12` жоқ болса, бар database volume-дары бар жобаға `.env.example` көшіріп қолданбаңыз. Compose-ты қайта іске қосу үшін бастапқы құпиялары бар `.env.lab12` файлын қауіпсіз backup-тан қалпына келтіріңіз; содан кейін ғана `.env.lab13` генерациялаңыз. Тек URL-ді оқу үшін Compose қажет емес (`docker logs smarteye-cloudflared`).

```powershell
$projectRoot = 'C:\Users\ASUS\Downloads\smarteye-v2\smarteye-publish'
Set-Location $projectRoot
if (-not (Test-Path .\.env.lab13)) {
  if (-not (Test-Path .\.env.lab12)) { throw '.env.lab12 жоқ; алдымен Lab 12 ортасын дайындаңыз.' }
  python .\scripts\setup_lab13.py
  if ($LASTEXITCODE -ne 0) { throw 'Lab 13 environment setup failed.' }
}
$compose = @('--project-name','smarteye-v2','--project-directory',$projectRoot,
  '--env-file',(Join-Path $projectRoot '.env.lab13'),
  '-f',(Join-Path $projectRoot 'docker-compose.yml'),
  '-f',(Join-Path $projectRoot 'docker-compose.lab12.yml'),
  '-f',(Join-Path $projectRoot 'docker-compose.lab13.yml'))
docker ps --filter "name=smarteye-cloudflared"
docker logs --tail=100 smarteye-cloudflared
.\scripts\get-tunnel-url.ps1
```

Бастапқы скриншот қажет болса, қауіпсіздік өзгерістерін қоспай тұрып URL-ді SecurityHeaders-та тексеріп алыңыз. Конфигурация өзгергеннен кейін оны қайта жасау бастапқы күйді дәлелдемейді.

```powershell
# Белсенді Compose жобасын және контейнерлердің project/port/volume сәйкестігін тексеру
docker compose @compose ps -a
$ids = docker compose @compose ps -aq nginx postgres_primary postgres_standby
if ($ids) {
  docker inspect $ids --format '{{.Name}} project={{index .Config.Labels "com.docker.compose.project"}} service={{index .Config.Labels "com.docker.compose.service"}} ports={{json .NetworkSettings.Ports}} mounts={{json .Mounts}}'
}
docker compose @compose config -q
# Әуелі тек Lab 14 сыртқы Nginx-тің белсенді конфигурациясын тексеру
docker compose @compose exec nginx nginx -t

# Ішкі web image build кезінде nginx -t орындайды; тек web репликаларын жаңартыңыз
docker compose @compose up -d --no-deps --build web web_replica
docker compose @compose exec web nginx -t
docker compose @compose exec web_replica nginx -t
docker compose @compose ps

# Тек локал Nginx-ті автоматты тексеру
.\scripts\test-lab14.ps1 -Url 'https://lab.local'

# Өз Quick Tunnel URL-ін бөлек тексеру: бір HTTP сұраныс және SecurityHeaders сканы
$url = 'https://<осы іске қосылған туннельдің-нақты-атауы>.trycloudflare.com'
curl.exe -k -I $url
```

`scripts/test-lab14.ps1` әдейі тек `https://lab.local` адресін қабылдайды: локал Nginx-ке 80 шағын параллель сұраныс жібереді, access log-тағы `status=429`, error log-тағы `limiting requests` және `limiting connections` жолдарын бөлек тексереді, содан соң қалыпты сұраныс 200 қайтаратынын растайды. Бұл екі лимитке бөлек іске қосылу дәлелі береді, бірақ көлемді DDoS сынағы емес. Quick Tunnel URL-і бұл жүктеме скриптіне берілмейді; оны тек өзіңіз іске қосқан туннель болса, бір `curl` сұранысымен және SecurityHeaders сканымен тексеріңіз. Бөгде сайтқа жүктеме жібермеңіз.

Қолданушының B скриншоты — осы түзетуге дейінгі scan: `Strict-Transport-Security` пен `Content-Security-Policy` жоқ. Web image-тер жаңартылған соң дәл сол URL-ді SecurityHeaders-та қайта тексеріп, `Final grade`, `Raw Headers` және `Missing Headers` жаңа скриншоттарын сақтаңыз. Жаңа скан орындалғанға дейін бағаны A/A+ деп көрсетпеңіз.

## Beta-тексерудің орындалу күйі

2026-12-03 күні read-only browser `HEAD` жауабы HTTP 200, HSTS/CSP жоқ, `X-Frame-Options: SAMEORIGIN` және `Server: cloudflare` екенін көрсетті. Source конфигурациясына upstream header deduplication және ішкі Nginx версиясын жасыру қосылды.

2026-12-10 күні `https://youth-symposium-recreational-counts.trycloudflare.com/` және `/survey` үшін HEAD тексерісі HTTP 200 қайтарды. Жауапта `Strict-Transport-Security: max-age=31536000; includeSubDomains` және `Content-Security-Policy` көрінді. `/api/health` `{"status":"ok","ok":true,"postgres":true,"primary_recovery":false,"standby_recovery":true}` қайтарды. `smarteye-nginx-proxy` healthy күйіне оралды; PostgreSQL контейнерлері және volume-дары өшірілмеді. Бұл бөлек тексеріс жаңадан жасалған live origin-нің security header-лерін растады. Локал 80-сұранымдық rate/connection сынағы әлі орындалған жоқ, сондықтан 429 дәлелі толтырылмаған.

GitHub-тағы `Men701/SMART-EYE` репозиторийіне осы Lab 14 source және есебі commit/push арқылы шығарылуда. Пайдалануға дайын қалу үшін commit SHA-ін тексеріп, GitHub `main`-дағы файлдардың бар-жоғын растау керек.

### GitHub-қа жарияланатын файлдар — бір данадан

**Қашықтағы файлдарды жаңарту:** `nginx/nginx.conf`, `docker-compose.lab12.yml`, `frontend/Dockerfile`, `infra/nginx/default.conf`, `README.md`, `scripts/get-tunnel-url.ps1`, `scripts/get_tunnel_url.py`.

**Қашықтағы репозиторийде жоқ, бір рет қосылатын файлдар:** `nginx/security_headers.conf`, `scripts/test-lab14.ps1`, `docs/lab14-report.md`.

Security header-лердің екінші көшірмесін жасамаңыз: ішкі және сыртқы Nginx сол бір `nginx/security_headers.conf` саясатын қолданады. `.env*`, TLS private key/certificate, Docker volume/database dump және жеке туннель кілттерін қоспаңыз. Бұл тізім тек файлдардың мақсатты күйі; GitHub-та commit/push әзірге жоқ.

2026-12-03 күні пайдаланушы жіберген браузер скриншотында `education-prominent-motivation-vocal.trycloudflare.com/catalog` үшін Cloudflare Error 1033 көрсетілген. Кейін URL-ге оқуға арналған сұраулар `/contacts`, `/catalog`, `/login` SPA беттері мен JS/CSS asset-терін қайтарды; `/health` және `/api/health` `status=ok`, `postgres=true`, ал `/nginx-health` `nginx ok` мәндерін қайтарды. Браузерде `/catalog` карточкалары рендерленіп, `/contacts`, `/login`, `/register` навигациясы ашылды. Қонақ сессиясының `GET /api/auth/me` 401 жауабы backend-тегі cookie міндеттілігіне байланысты күтілетін жағдай. Root `/` бөлек landing entrypoint-ін көрсетеді. Сонымен қатар SecurityHeaders скриншоты root үшін B бағасын, төрт бар тақырыпты және жетіспейтін HSTS/CSP-ны көрсетті; browser response header шалту да осыны растады. 1033-тің түпкі себебі анықталмады. Docker журналы, жергілікті rate-limit, жаңа конфигурацияның deploy-ы және кейінгі SecurityHeaders бағасы әлі тексерілмеген.

**Қолданушы тексергенде:** Compose басқару үшін `.env.lab13` және дұрыс overlay конфигурациясы керек; ал бар туннель журналын оқу үшін жоба түбірінен `docker logs --tail=100 smarteye-cloudflared` не `.\scripts\get-tunnel-url.ps1` жеткілікті. Тек Lab 12/13 контейнерлері мен күтілген порт/volume-дар екені расталса ғана Nginx-ті жаңартыңыз. Кейін `.\scripts\test-lab14.ps1 -Url 'https://lab.local'` сәтті аяқталуы, локал бет/health/static үшін HTTP 200, ал access log-та `status=429` көрінуі керек. SecurityHeaders бағасы мен скриншоттарды өз Quick Tunnel URL-ін сканерлегеннен кейін ғана төмендегі кестеге енгізіңіз. Бастапқы скриншот бұрын сақталмаса, оны өзгерістен кейінгі тексеріспен алмастыруға болмайды.

## Алдын ала өзіндік балл (ресми емес)

Төмендегі баға тек қазіргі файлдар мен қолдағы дәлелдерге сүйенген сақтықпен жасалған өзіндік есеп; оқытушының ресми бағасы емес.

| Критерий | Ең көбі | Қазіргі дәлел | Алдын ала балл |
|---|---:|---|---:|
| Бастапқы аудит және дәлел | 15 | Қазіргі сыртқы сканның B скриншоты бар; бірақ өзгеріске дейінгі бастапқы scan/curl және контейнер күйі жоқ | 8 |
| Security headers дұрыс конфигурацияланған | 30 | Ортақ policy екі proxy деңгейіне қосылды, duplicate header сүзгісі және Nginx version hiding бар; image rebuild/post-deploy тексерісі жоқ, CSP-де `unsafe-inline` бар | 20 |
| Rate және connection limit жұмыс істейді | 25 | Екі limit бапталған және локал тест скрипті бар; 429 логы жоқ әрі екі лимит бөлек дәлелденбеген | 10 |
| SecurityHeaders қайта тексерілген | 15 | Скриншотта B, HSTS/CSP missing; түзетуден кейін A/A+ scan әлі жоқ | 5 |
| GitHub commit және қорытынды | 15 | Қорытынды мәтіні дайын; commit/push жоқ | 5 |
| **Барлығы** | **100** | Бұл шартты өзіндік баға; runtime дәлелдер мен жариялау әлі қажет | **48** |

48/100 — мұғалім бағасы емес, қолдағы файл/скриншотқа негізделген шамалау. Source конфигурациясы толықтырылды, бірақ live контейнерде іске қосылғаны дәлелденбеді; жария URL-де HSTS/CSP әлі жоқ. Келесі қадам — web image-терді қайта құрып, header мәндерінің бір рет шығатынын растау, локал 429 тестін өткізу, SecurityHeaders-ты қайта сканерлеу және GitHub commit/push жасау. Жүктемелік тесті тек локал `lab.local` origin-іне жіберіңіз.

## Бағалау критерийлерінің нақты мәртебесі

| Критерий | Мәртебе | Растайтын дәлел / жетіспейтіні |
|---|---|---|
| Бастапқы аудит және дәлел | Ішінара орындалды | Қолданушының B скриншоты root жауапта HSTS/CSP жоқ екенін көрсетеді; `curl -I` және бастапқы күйдің container дәлелі жоқ |
| Security headers дұрыс конфигурацияланған | Source түзетілді, runtime әлі емес | Ортақ конфигурация сыртқы proxy мен ішкі web Nginx-ке қосылды; build, `nginx -t`, deploy және raw headers тексеруі қажет |
| Rate/connection limit жұмыс істейді | Ережелер енгізілді, орындалғаны дәлелденбеді | `10r/s`, burst 20, connection 20 бапталған; 80 сұраныс пен `status=429` log жоқ |
| SecurityHeaders қайта тексерілген | Ішінара | Қолданушы жіберген скан B; HSTS/CSP missing. Түзетуден кейінгі скриншот/баға қажет |
| GitHub commit және қорытынды | Ішінара орындалды | Қорытынды мәтіні төменде бар; GitHub commit/push жасалмаған |

**Қорытынды баға:** тапсырманың конфигурация және түсіндірме мәтіні дайын, бірақ live дәлелдер, SecurityHeaders скриншоттары және GitHub commit/push болмағандықтан, бес бағалау тармағының барлығы жабылған жоқ. Бұл есеп 100 балл алды деп мәлімдемейді.

## Нәтиже және тапсыру дәлелдері

| Өлшем | Дейін | Кейін | Дәлел |
|---|---|---|---|
| SecurityHeaders бағасы | Өлшенбеді | SecurityHeaders-та қайта тексеріп толтыру | Бастапқы және соңғы скриншот |
| Қалыпты HTTPS сұранысы | Өлшенбеді | `scripts/test-lab14.ps1` орындағаннан кейін толтыру | HTTP 200 нәтижесі |
| 80 локал сұраныс | Жоқ | Скрипт орындағаннан кейін толтыру | Nginx логындағы `status=429` |
| Шектеуден кейінгі сұраныс | Жоқ | Скрипт орындағаннан кейін толтыру | HTTP 200 нәтижесі |
| Nginx конфигурациясы | Тексерілмеді | `nginx -t` орындағаннан кейін толтыру | Терминал нәтижесі |
| Сайт, static, health, карта, тіркелу, әкімші | Каталог карточкалары, байланыс/кіру/тіркелу беттері және карта iframe-і ашылды; login/register submit пен admin тексерілмеді | Auth-ты тест аккаунтпен, admin рөлін және карта плиткаларын тексеру | Браузер скриншоты/HTTP header |

Соңғы тексерісте мынаны белгілеңіз: басты бет ашылады; `/static/style.css` 200 береді; `/health` қалыпты; `curl -I` жауабында жеті security header бар; карта/өнім суреттері CSP арқылы бұғатталмаған; тіркелу/кіру мен әкімші панелі жұмыс істейді.

## Қорытынды

HTTP security headers браузердегі MIME sniffing, clickjacking, referrer және кейбір скрипт/ресурс тәуекелдерін шектейді, бірақ серверге келетін көлемді трафикті тоқтатпайды. Nginx `limit_req` пен `limit_conn` бір IP-ден келетін артық сұраныстарды шектеуге бапталған; локал сынақ жүргізілмегендіктен, 429 жауабы әлі дәлелденген жоқ. Quick Tunnel-де бірнеше келуші Nginx-ке бір cloudflared IP арқылы көрінуі мүмкін, сондықтан бір ортақ лимитке түсуі ықтимал. Нақты DDoS шабуылына қарсы CDN/WAF, провайдердің желілік қорғанысы, сенімді клиент IP конфигурациясы, бақылау және масштабтау қажет; 80 сұраныстық локал сынақ мұндай шабуылға тең емес.
