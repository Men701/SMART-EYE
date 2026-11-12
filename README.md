# SmartEye

SmartEye — дүкен қауіпсіздігін басқаруға арналған MVP. Жоба камера оқиғаларын тексеруді, тауар есебін, клиенттерге арналған қызметтер каталогын және әкімшілік панельді бір жүйеге біріктіреді.

## Жүйе құрылымы

```text
Браузер
  ├─ Ашық каталог, тіркелу, сауалнама, байланыс
  └─ Қызметкер/әкімші порталы
              │
              ▼
          Nginx web ──► FastAPI
                           ├─ Жазу және аутентификация ──► PostgreSQL primary
                           └─ Каталог пен есептер ──────► PostgreSQL standby
                                                              ▲
                                                WAL streaming ─┘
```

Тіркелу, кіру, сауалнама және әкімшілік CRUD primary серверіне жазылады. Қызметтер каталогы, кеңселер және сауалнама есебі standby серверінен оқылады. Әкімші жасаған өзгеріс primary-да расталады; standby-ға таралуы асинхронды болуы мүмкін.

Негізгі байланыстар:

```text
users 1 ─── * survey_responses * ─── 1 products
offices — жеке кеңсе анықтамалығы
stores 1 ─── * products (қойма есебі мен каталог жазбалары)
```

Қызмет каталогының жоспарлары `products` кестесінде `is_catalog=true` белгісімен сақталады. Қоймадағы тауарлар `is_catalog=false` болып қалады. Бұл каталог бағасын және қойма қалдығын араластырмайды. Сауалнама жауабы пайдаланушы мен қызметке сыртқы кілттермен байланысады. Пайдаланушы өшірілсе, жауаптағы `user_id` босатылады; қызмет өшірілсе, соған қатысты жауаптар каскадты өшеді.

## Іске қосу

Қажет: Docker Desktop және Docker Compose.

```powershell
Copy-Item .env.example .env
docker compose config
docker compose up -d --build
docker compose ps
```

Келесі беттер ашылады:

- Негізгі бет: http://localhost:8082/
- Қызметтер каталогы: http://localhost:8082/catalog
- Тіркелу/кіру: http://localhost:8082/register және http://localhost:8082/login
- Сауалнама: http://localhost:8082/survey
- Кеңселер мен GitHub: http://localhost:8082/contacts
- Қызметкер/әкімші порталы: http://localhost:8082/app/
- API құжаттамасы: http://localhost:8082/api/docs
- API health: http://localhost:8000/api/health (қысқа alias: http://localhost:8000/health)

Локальді стенд иесі мен менеджердің демо тіркелгілерін seed арқылы жасайды. Құпиясөздерді ашық README-де жарияламаңыз; ортақ серверге шығар алдында ауыстырыңыз. Клиентті тіркелу бетінен жасаңыз. Тіркелу формасы рөлді қабылдамайды; клиентке `customer` рөлі сервер жағында беріледі.

## Негізгі мүмкіндіктер

- Ашық қызметтер каталогы: іздеу, санат сүзгісі, толық сипаттама, ерекшеліктер, аудитория және баға.
- Клиент тіркелгісі: email және құпиясөз, сервер жағында scrypt hash, HttpOnly сессия cookie.
- Сауалнама: қызмет, 1–5 баға, пайдалану ниеті және пікір. Жіберу үшін тіркелу қажет.
- Байланыстар: Астана мен Алматыдағы шамамен көрсетілген кеңселер, телефон, email және OpenStreetMap картасы.
- Әкімші панелі: қызметті құру/өңдеу/жариялау/жасыру; кеңселерді CRUD ету; тіркелген клиенттерді және сүзгіленетін сауалнама жауаптарын көру.
- ИИ сценарийінің анимациясы: затты қалдыру және басқа уақытша тректің жақындау жағдайларын көрсетеді. Кірген әкімші/менеджер демо оқиғаны primary-ге тіркей алады; анимация нақты камера детекторы емес.
- Рұқсат: қызметкерлер тізімі мен клиенттер тізімі құпиясөзді және hash-ті қайтармайды. Әкімшілік API серверде `owner` немесе `manager` рөлін тексереді.
- Қауіпсіздік: параметрленген SQL, сұрау валидациясы, rate limit, CSRF double-submit тексеруі, HttpOnly сессия cookie.
- Сақтау: PostgreSQL primary және standby деректері бөлек Docker volume ішінде сақталады.

ИИ демоның шектеулері мен келесі камера PoC кезеңдері [docs/ai-simulator.md](docs/ai-simulator.md) құжатында берілген.

## Репликацияны қарау

```powershell
docker compose exec postgres_primary psql -U smarteye -d smarteye -c "SELECT client_addr,state,sync_state FROM pg_stat_replication;"
docker compose exec postgres_standby psql -U smarteye -d smarteye -c "SELECT pg_is_in_recovery();"
```

Бірінші сұрау standby қосылымын `streaming` күйінде көрсетуі керек. Екінші сұрау `t` қайтарса, сервер standby режимінде және read-only болады. Каталог пен сауалнама есептері standby-дан оқылады; standby тоқтаса, ашық оқу сұраулары уақытша істемеуі мүмкін. Standby резервтік көшірмені және автоматты failover-ды алмастырмайды.

Контейнерді қайта іске қосу дерекқор volume-дарын сақтайды:

```powershell
docker compose restart
```

`docker compose down -v` командасы дерекқор volume-дарын да өшіреді; деректерді сақтағыңыз келсе, оны қолданбаңыз.

## GitHub-қа өзіңіз жариялау

Бұл бумаға GitHub push жасалмайды. Репозиторий жасағаннан кейін оның URL-ін `.env` ішіндегі `GITHUB_REPOSITORY_URL` мәніне қойып, `docker compose up -d --build api web` орындаңыз. Сілтеме `/contacts` бетіндегі GitHub бөлігінде шығады. `.env` файлында құпия мәндер болуы мүмкін; `.gitignore` оны commit-ке қоспайды. Репозиторийге осы жобаның бумасынан `README.md`, `backend`, `frontend`, `db`, `infra`, `docker-compose.yml` және `.env.example` қосыңыз.

## Ескерту

Compose PostgreSQL 17 образын қолданады. PostgreSQL 16-дағы бастапқы деректер PostgreSQL 17-ге логикалық көшірілді. Бұрынғы `smarteye-v2_pg_primary` және `smarteye-v2_pg_standby` томдары өзгеріссіз сақталған; PostgreSQL 17 үшін `smarteye-v2_pg_primary_v17` және `smarteye-v2_pg_standby_v17` томдары қолданылады. Қосымша көшірме `smarteye-v2_pg_migration_backup` Docker томында сақталған. Деректерді сақтау үшін `docker compose down -v` командасын орындамаңыз.
