#!/bin/bash
# Primary: репликация рөлі, физикалық слот және pg_hba ережесі.
set -euo pipefail

: "${REPLICATOR_PASSWORD:=repl_pass}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  DO \$\$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'replicator') THEN
      CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD '${REPLICATOR_PASSWORD}';
    END IF;
  END
  \$\$;
  SELECT pg_create_physical_replication_slot('standby_slot')
   WHERE NOT EXISTS (SELECT 1 FROM pg_replication_slots WHERE slot_name = 'standby_slot');
EOSQL

# Контейнерлер арасындағы репликация қосылымына рұқсат
if ! grep -q "^host replication replicator all" "$PGDATA/pg_hba.conf"; then
  echo "host replication replicator all scram-sha-256" >> "$PGDATA/pg_hba.conf"
fi

echo "[primary] репликация дайын: replicator + slot standby_slot"
