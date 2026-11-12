# Active tasks

Last updated: 2026-11-06

## Landing page animations

- [x] Add a responsive, privacy-safe animated store scene beside the landing hero copy.
- [x] Animate the dashboard preview with clearly labeled demo events, scan accents, and reduced-motion support.
- [x] Build and deploy only the web service; verify the landing page and API health without restarting database services.

## Completed work

### Kazakh UI and LAB theme/contrast

- [x] Make every app entry point use Kazakh labels regardless of saved browser language.
- [x] Improve LAB page contrast and localize visible interface text.
- [x] Correct idle replication-lag reporting and add a regression test.
- [x] Build and deploy only API/web; verify UI routes and API health.

### Product inventory and loss-incident workflow

- [x] Add a product catalog and stock ledger, separate from found property.
- [x] Add human-reviewed loss reporting, investigation, confirmation, return, closure, and actor/time history.
- [x] Add the Kazakh admin inventory page, product edit flow, status filtering, incident history, response time, and camera-event link.
- [x] Protect stock integrity: reject duplicate SKUs, zero adjustments, and confirmations that would make stock negative.
- [x] Add regression coverage and deploy only API/web; database services and volumes were not restarted or removed.

### Barcode catalog and named demo staff

- [x] Add per-store unique product barcodes and scanner-friendly lookup/search.
- [x] Expand the demo catalog to 40 grocery, household, and other retail products with clearly synthetic in-store codes.
- [x] Replace generic demo staff labels with personal sample names.
- [x] Add duplicate/invalid barcode checks and tests for lookup, catalog size, and sample-code check digits.
- [x] Apply an additive PostgreSQL barcode migration and deploy only API/web; database services and volumes remained running.

Verification:
- Production frontend build and strict `tsc --noEmit` passed; all 25 API tests passed.
- Live browser lookup found a catalog product by barcode, and the Users page showed the new demo names.
- API health and PostgreSQL are healthy. Demo products/codes are not the shop's actual catalog; POS and RTSP are not connected.

## Next task

- [ ] Load the shop's real product/barcode/stock export and connect POS and camera/edge analysis before claiming automatic theft detection.

## Current task — customer cases and camera status

- [x] Commit customer case submissions before returning success; read staff cases and public status from primary for immediate visibility.
- [x] Refresh the staff queue every 15 seconds, surface list/detail load errors, and avoid showing a false zero while loading.
- [x] Refresh camera heartbeat from accepted edge events and disclose demo/heartbeat-only behavior in Kazakh.
- [x] Scope case and camera detail/mutation routes to the signed-in user's store.
- [x] Add regression coverage; frontend Docker build passed and 46 focused backend tests passed using isolated SQLite.
- [x] Deploy only API and web; verify the running containers, public routes, API health, and Kazakh admin pages. PostgreSQL services and volumes were not restarted or modified.

Verification:
- Production Vite build passed in the Docker image. Pylance reported no Python syntax errors in the changed backend/test files.
- `tests/test_api.py` and `tests/test_regressions.py`: 46 passed, 1 upstream Starlette deprecation warning.
- Live `/api/health` returned `{"ok":true,"postgres":true,"version":"1.0.0"}`; `/`, `/app/`, and `/find/` returned HTTP 200.
- Browser check showed existing customer cases in the staff queue and the camera page's Kazakh demo/heartbeat-only disclosure. No test cases were inserted into the live database.
- Actual RTSP stream analysis, camera model training, and POS integration remain unimplemented; these require real device/edge details and labeled footage/data.
