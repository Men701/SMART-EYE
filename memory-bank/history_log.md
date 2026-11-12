# Project history

Keep dated entries concise. Record meaningful code/configuration changes, deployment effects, and how they were verified. Do not store credentials or secrets here.

## 2026-11-06 — Workspace memory and Copilot setup

- Added project-wide Copilot guidance at the open workspace root (`.github/copilot-instructions.md`) and project context in `memory-bank/project_logic.md` and `memory-bank/active_tasks.md`.
- Set the Compose project name in `smarteye/docker-compose.yml` to `smarteye-v2` to avoid collisions with other SmartEye stacks.
- Fixed the Vite multi-page build: the public landing page now lives at `smarteye/frontend/landing/index.html`; Vite emits all four pages, and `smarteye/frontend/Dockerfile` copies the landing build to Nginx's root.
- Rebuilt and ran the project from `smarteye/`. Verified the site at `http://localhost:8082/`, the `/app/`, `/find/`, and `/lab/` routes, frontend assets, and `/api/health`. PostgreSQL health reported true.
- The previous web container that had occupied port 8082 was stopped, not deleted. Its database containers/data were left untouched. A separate web service on port 8083 was also left running.
- Current Docker state is a point-in-time observation; inspect it again before future restarts or port changes.

## 2026-11-06 — Kazakh UI and LAB fixes

- Locked the UI language to Kazakh, removed language toggles, translated remaining visible LAB and admin labels, and localized API/network error messages.
- Forced the LAB page to the light theme, corrected its document title and standby role label, and improved text contrast on white cards.
- Fixed replication lag reporting so an idle but fully replayed standby shows `0` instead of the age of its last transaction; added a regression test.
- Passed the focused replication-lag regression test, strict TypeScript check, and Vite production build.
- Built and deployed only the API and web containers. Verified `/`, `/app/`, `/find/astana-1`, `/lab/` and `/api/health` return 200; API reports PostgreSQL healthy, standby read-only, and lag `0.0` seconds. Database containers and volumes were left untouched.

## 2026-11-06 — Product inventory and loss-incident workflow

- Added a product catalog with SKU uniqueness, safe edits, low-stock indicators, manual stock adjustments, and a quantity ledger. This remains separate from the found-property register.
- Added loss-incident reporting and human-reviewed status transitions with occurrence, detection, investigation/response, confirmation, return, and closure times; notes and actors are visible in the incident history and audit log.
- Stock is reduced only when a manager confirms a loss and restored when the item is marked returned. Confirmation is rejected if it would make stock negative. Demo staff labels remain neutral.
- Added the Kazakh `/app/inventory` page with product editing, incident status filters, action history, response time, and a link from camera events.
- Frontend production build and strict TypeScript check passed. All 25 API tests passed. The full backend suite had 46 passes and one unrelated failure in `test_fsm.py::test_all_targets_exist_as_states` for `detected -> discarded`.
- Built and deployed only the API and web containers. `/`, `/app/`, `/app/inventory`, `/find/`, `/lab/`, and `/api/health` returned 200; authenticated inventory API returned products and incidents; PostgreSQL health was true. Database services and volumes were left untouched.
- Live RTSP analysis and POS stock integration are not connected. Browser visual inspection could not run because Playwright Chromium is not installed.

## 2026-11-06 — Product barcodes and grocery demo catalog

- Added a per-store unique numeric barcode to products with an additive PostgreSQL column/index migration, duplicate validation, search, and an authenticated lookup endpoint.
- Added scanner-friendly barcode lookup to `/app/inventory` for USB/Bluetooth keyboard-wedge scanners. Results show the matched catalog item, expected stock, and related incident information; a scanned barcode alone is not proof of theft or physical shelf stock.
- Expanded the explicitly demo-only catalog to 40 sample grocery, household, and other retail products. Assigned valid-check-digit EAN-13 test values from the 20 restricted in-store prefix; they are not manufacturer GTINs.
- Changed the four demo users to sample personal names. Only known demo account emails in named demo stores are affected.
- Production builds, strict TypeScript validation, and all 25 API tests passed. Confirmed live barcode lookup, healthy API/PostgreSQL, and visible sample names in the browser. Deployed API/web only; database containers/volumes remained running.
- Actual store data, POS synchronization, and RTSP/edge-video analysis are still external inputs/integrations and must not be represented as active.

## 2026-11-06 — Landing-page animations

- Added a responsive, faceless SVG store-scene illustration beside the hero text, with alternating operator-review demo states and explicit disclosure that camera/POS analysis is not connected.
- Animated the dashboard preview with rotating synthetic events, a changing demo counter, scan accents, and audit indicator; added a pointer spotlight, subtle background glow, and responsive layout.
- Motion pauses when the tab is hidden and is disabled for `prefers-reduced-motion`. No frontend dependencies were added.
- Docker production build and strict TypeScript check passed. Recreated only the web service with `docker compose up -d --no-deps web`; database services were not restarted and volumes were untouched.
- Verified the site and API health returned HTTP 200, the API reported PostgreSQL healthy, and the landing page rendered in the browser. Checked 1440px desktop and 390px mobile widths (no horizontal overflow) and confirmed demo updates stop with reduced motion enabled.

## 2026-11-06 — Customer case visibility and camera status

- Customer case creation now commits before success is returned. Staff case list/detail and public status reads use PostgreSQL primary to avoid standby replication lag; the admin queue refreshes every 15 seconds and shows fetch errors rather than an empty-state fallback.
- The case page keeps its count unknown until the list loads and surfaces detail-fetch errors with a retry action.
- Accepted edge events refresh the matched camera's heartbeat. The Kazakh camera page explicitly labels demo heartbeats and states that RTSP video processing and automatic theft detection are not connected.
- Restricted case and camera detail/mutation lookups to the authenticated user's store; added regressions proving cross-store case and camera mutations are rejected without changing the foreign records.
- Production frontend Docker build passed. The focused API/regression suites passed (46 tests) in a temporary container using isolated SQLite; Pylance found no syntax errors in the changed Python files.
- Deployed only API and web using `docker compose up -d --no-deps --build api web`. PostgreSQL primary/standby stayed running, no database migration or live test write occurred, and `/api/health` remained healthy. `/`, `/app/`, and `/find/` returned HTTP 200; browser verification showed existing admin cases and the camera disclosure in Kazakh.
- Camera model training, RTSP processing, and POS synchronization still need the shop's real camera/edge details, footage, and product/POS data; no AI theft-detection model was trained or enabled.
