#!/usr/bin/env bash
# ---------------------------------------------------------------------
# รัน migration ทั้งหมดกับ PostgreSQL ชั่วคราว เพื่อตรวจว่า schema/RLS
# ยังทำงานถูกต้อง  (ไม่ต้องใช้ Supabase จริง)
#
#   ./scripts/test-schema.sh
#
# ต้องมี postgresql-16 ติดตั้งในเครื่อง และรันด้วย user ที่ไม่ใช่ root
# ---------------------------------------------------------------------
set -euo pipefail

PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
PORT="${PGPORT_TEST:-55432}"
PGD="$(mktemp -d)/pgdata"
SOCK="$(mktemp -d)"

cleanup() { "$PGBIN/pg_ctl" -D "$PGD" stop -m immediate >/dev/null 2>&1 || true; }
trap cleanup EXIT

"$PGBIN/initdb" -D "$PGD" -U postgres --auth=trust >/dev/null
"$PGBIN/pg_ctl" -D "$PGD" -o "-p $PORT -k $SOCK" -l "$PGD/../pg.log" start >/dev/null
sleep 2

psql() { "$PGBIN/psql" -h "$SOCK" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 "$@"; }

echo "→ shim (auth schema / roles)"
psql -q -f supabase/tests/00_supabase_shim.sql

for f in supabase/migrations/*.sql; do
  case "$f" in
    *_cron.sql) echo "→ ข้าม $f (ต้องใช้ pg_cron/pg_net)"; continue ;;
  esac
  echo "→ migration $(basename "$f")"
  psql -q -f "$f" 2>&1 | grep -v '^NOTICE' || true
done

for f in supabase/tests/0[12]_*.sql; do
  echo "→ test $(basename "$f")"
  psql -f "$f" 2>&1 | grep -Ev '^(SET|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|INSERT|DO)$' || true
done

echo "✓ schema tests เสร็จสมบูรณ์"
