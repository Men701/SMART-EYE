#!/usr/bin/env bash
# SmartEye smoke-тест: docker compose up -d --build кейін іске қосыңыз.
# Қолдану: bash scripts/smoke.sh   (INGEST_KEY .env-дегі мәнмен бірдей болуы керек)
set -euo pipefail
BASE="${BASE:-http://localhost:8082}"
INGEST_KEY="${INGEST_KEY:-dev-only-ingest-key-change-me}"
pass() { echo "  [OK]   $1"; }
fail() { echo "  [FAIL] $1"; exit 1; }

echo "1) API тірі ме"
curl -sf "$BASE/api/health" | grep -q '"ok":true' && pass "/api/health" || fail "/api/health"

echo "2) Lab статусы: primary + standby"
STATUS=$(curl -sf "$BASE/api/lab/status")
echo "$STATUS" | grep -q '"write_node"' && pass "write_node бар" || fail "write_node жоқ"
echo "$STATUS" | grep -q '"read_only_enforced":true' && pass "standby read-only (сервер растады)" \
  || echo "  [WARN] read_only_enforced!=true — standby әлі дайын емес болуы мүмкін"

echo "3) Ингест кілті: SECRET_KEY-тің префиксі қабылданбауы керек"
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/events/ingest" \
  -H 'Content-Type: application/json' -H 'x-ingest-key: dev-only-change-' \
  -d '{"event_id":"smoke-bad-'$RANDOM'","type":"shelf_concealment"}')
[ "$CODE" = "401" ] && pass "қате кілт → 401" || fail "қате кілт → $CODE"

echo "4) Идемпотенттілік: бірдей event_id екі рет жіберілсе де бір оқиға"
EID="smoke-$(date +%s)-$RANDOM"
BODY="{\"event_id\":\"$EID\",\"store_slug\":\"astana-1\",\"type\":\"shelf_concealment\",\"confidence\":\"low\"}"
R1=$(curl -sf -X POST "$BASE/api/events/ingest" -H 'Content-Type: application/json' -H "x-ingest-key: $INGEST_KEY" -d "$BODY")
R2=$(curl -sf -X POST "$BASE/api/events/ingest" -H 'Content-Type: application/json' -H "x-ingest-key: $INGEST_KEY" -d "$BODY")
echo "$R1" | grep -q '"created":true' && pass "бірінші жіберу: created=true" || fail "бірінші жіберу"
echo "$R2" | grep -q '"created":false' && pass "екінші жіберу: created=false" || fail "екінші жіберу"

echo "5) Кері форматты уақыт → 422 (500 емес)"
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/events/ingest" \
  -H 'Content-Type: application/json' -H "x-ingest-key: $INGEST_KEY" \
  -d '{"event_id":"smoke-ts-'$RANDOM'","type":"shelf_concealment","occurred_at":"абракадабра"}')
[ "$CODE" = "422" ] && pass "occurred_at=қате → 422" || fail "occurred_at → $CODE"

echo "6) Логин brute-force лимиті (жиынтық 429 көрініс беруі керек)"
GOT429=0
for i in $(seq 1 25); do
  C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/auth/login" \
    -H 'Content-Type: application/json' -d '{"email":"owner@smarteye.kz","password":"wrong-pass-'$i'"}')
  [ "$C" = "429" ] && GOT429=1 && break
done
[ "$GOT429" = "1" ] && pass "лимит іске қосылды" || fail "лимит жұмыс істемеді"

echo "7) Демо-аккаунттар тек демо-режимде"
curl -sf "$BASE/api/auth/accounts" >/dev/null && pass "SEED_DEMO=1: тізім қолжетімді" || fail "accounts"

echo
echo "Барлық негізгі тексерулер өтті. Репликацияны қосымша тексеру:"
echo "  docker compose exec postgres_standby psql -U smarteye -d smarteye -c 'select pg_is_in_recovery();'"
echo "  docker compose exec postgres_primary psql -U smarteye -d smarteye -c 'select client_addr,state from pg_stat_replication;'"
