#!/bin/sh
# Standby: pg_basebackup + standby.signal. Дерек бар болса — қайта көшірмейді.
set -e

PRIMARY_HOST="${PRIMARY_HOST:-postgres_primary}"
PRIMARY_PORT="${PRIMARY_PORT:-5432}"
PGDATA="${PGDATA:-/var/lib/postgresql/data/pgdata}"
REPLICATOR_USER="${REPLICATOR_USER:-replicator}"
REPLICATOR_PASSWORD="${REPLICATOR_PASSWORD:-repl_pass}"
SLOT="${REPLICATION_SLOT:-standby_slot}"

if [ ! -s "$PGDATA/PG_VERSION" ]; then
  echo "[standby] базалық backup күтілуде ($PRIMARY_HOST:$PRIMARY_PORT)…"
  rm -rf "$PGDATA" && mkdir -p "$PGDATA" && chmod 0700 "$PGDATA"

  until PGPASSWORD="$REPLICATOR_PASSWORD" pg_basebackup \
        -h "$PRIMARY_HOST" -p "$PRIMARY_PORT" -U "$REPLICATOR_USER" \
        -D "$PGDATA" -Fp -Xs -S "$SLOT" --checkpoint=fast -P; do
    echo "[standby] қайталау 3 сек…"; sleep 3
  done

  cat >> "$PGDATA/postgresql.auto.conf" <<CONF
primary_conninfo = 'host=$PRIMARY_HOST port=$PRIMARY_PORT user=$REPLICATOR_USER password=$REPLICATOR_PASSWORD application_name=standby1'
primary_slot_name = '$SLOT'
recovery_target_timeline = 'latest'
CONF
  touch "$PGDATA/standby.signal"
  chmod 0700 "$PGDATA"
  echo "[standby] backup дайын, standby.signal қойылды"
else
  echo "[standby] бар дерек табылды — қайта көшірілмейді"
fi

exec docker-entrypoint.sh postgres
