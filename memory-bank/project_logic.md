# SmartEye project logic

Last verified: 2026-11-06

## Purpose and architecture

SmartEye is a store-monitoring and lost-property application. The VS Code workspace root contains the application and Docker Compose project in the `smarteye/` directory.

- `smarteye/backend/app/` contains the FastAPI API, SQLAlchemy models and services, authentication, event and case workflows, audit, and LAB replication endpoints.
- `smarteye/frontend/` contains the React + TypeScript + Vite landing page, admin portal, customer find flow, and LAB portal.
- `smarteye/infra/nginx/default.conf` serves the static frontend and proxies `/api/` to the API service.
- `smarteye/db/` contains PostgreSQL initialization and replication SQL/scripts.
- `smarteye/tests/` contains Python API, FSM, and regression tests; `smarteye/scripts/smoke.sh` exercises a running deployment.

## Inventory and loss-incident workflow

- The admin page is `/app/inventory`. Product inventory (`Product`) is separate from the found-property register (`FoundItem`).
- Product SKU, price, stock, and low-stock threshold are editable by owners/managers. Stock changes are kept in `InventoryLedger`; zero adjustments and duplicate SKUs are rejected.
- Products have a unique per-store numeric barcode (4–14 digits). The page supports keyboard-wedge USB/Bluetooth scanner input, barcode lookup, and barcode search. Lookup reports the catalog record and expected database stock; it does not prove that the physical item is currently on a shelf.
- The 40 sample products include groceries, household supplies, and other retail goods. Their 20-prefix EAN-13 values are synthetic in-store demo codes, not manufacturer GTINs. Real stock/catalog data must come from the shop's packages or POS export; demo records must not be treated as actual store data.
- A suspected loss is a `LossIncident`, not an immediate stock deduction. Staff can report an incident and start an investigation; an owner/manager must confirm it before stock is reduced. Confirming cannot take stock below zero. Marking a confirmed incident as returned restores stock and records the return time. Incident transitions, notes, actors, and times are available from the action history and audit log.
- Incident records preserve occurrence/detection, investigation/response, confirmation, return, and closure times. This workflow is human-reviewed; the application does not currently analyze RTSP video or import stock from POS.
- Demo inventory and staff labels are initialized by `backend/app/seed.py`; the four known demo accounts use sample names, while real staff accounts are not renamed.
- Inventory API routes are under `/api/inventory/` (products, stock adjustment/history, incident list/create/transition/history, and summary).

## Runtime and ports

The Compose file is `smarteye/docker-compose.yml`; its project name is `smarteye-v2`.

| Component | Compose service | Host address / port |
|---|---|---|
| Web (Nginx) | `web` | `http://localhost:8082` |
| API (through Nginx) | `api` | `http://localhost:8082/api/`; health: `/api/health` |
| API (direct) | `api` | `localhost:8000` |
| PostgreSQL primary | `postgres_primary` | `localhost:5432` |
| PostgreSQL standby | `postgres_standby` | `localhost:5433` |

Compose uses PostgreSQL 16 Alpine, a primary plus streaming standby, FastAPI, and Nginx. The API writes to the primary and normally reads from the standby; customer case list/detail/status routes read from primary to guarantee read-after-write visibility. Compose named volumes persist database data. Never remove these volumes as part of routine build/restart work.

## Customer cases and camera monitoring

- Public customer case submission commits the case before returning success. Staff queue refresh is manual and every 15 seconds; list/detail load failures are shown instead of being presented as an empty queue, and the count stays unknown until the list loads.
- Case details and staff case mutations are scoped to the signed-in user's store. Camera heartbeat and simulated-offline mutations are likewise store-scoped.
- Camera status is heartbeat-based. An accepted edge event updates the heartbeat when its store and camera name match. Compose enables `SEED_DEMO`, so the UI explicitly identifies synthetic camera data and states that RTSP video analysis and automatic theft detection are not connected.

At the latest verification on 2026-11-06, this project's API and web containers were rebuilt and healthy; PostgreSQL primary and standby remained running and healthy. A separate SmartEye web container had previously been observed on port 8083 and was not touched. Re-check all containers and ports before future deployment; this note can become stale.

## Build, run, and verify

Open a terminal in `smarteye/` before running:

```powershell
docker compose up -d --build
docker compose ps
curl.exe -I http://localhost:8082/
curl.exe http://localhost:8082/api/health
```

The successful health response should include `"ok":true` and `"postgres":true`. Run the smoke test in a Bash-compatible shell when appropriate:

```sh
bash scripts/smoke.sh
```

## Frontend routing detail

Vite builds four HTML entry points: `smarteye/frontend/landing/index.html`, `smarteye/frontend/app/index.html`, `smarteye/frontend/find/index.html`, and `smarteye/frontend/lab/index.html`. The Docker image copies the built landing HTML to Nginx's root `index.html`; the other applications remain under `/app/`, `/find/`, and `/lab/`. Preserve this arrangement when editing the Vite config or frontend Dockerfile.

The public landing page uses inline SVG and CSS for its animated store-scene illustration and dashboard preview. The rotating preview values/events are synthetic demo content, not live camera, POS, or store data. The illustration uses a faceless silhouette, labels operator review, honors reduced-motion preferences, and pauses its motion when the page is hidden.

## Configuration and data safety

Compose supports environment overrides for database and application secrets. Do not copy secret values into this file or other tracked documentation. Before changing ports, Compose project naming, or database volume mappings, inspect the live Docker state and explain any impact.
