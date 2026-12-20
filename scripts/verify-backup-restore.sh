#!/usr/bin/env bash
set -euo pipefail

# ---------------------------------------------------------------------------
# Staging Backup & Restore Verification Drill
# Dumps the source PostgreSQL DB (or uses BACKUP_FILE), restores it into an
# isolated temporary database, validates migrations & data invariants, times
# the restore (RTO check), and drops the temp DB on exit.
#
# Never modifies the source database.
#
# Usage:
#   bash scripts/verify-backup-restore.sh
#   DOCKER_CONTAINER=horology-postgres bash scripts/verify-backup-restore.sh
#   SOURCE_DATABASE_URL="postgresql://..." bash scripts/verify-backup-restore.sh
#   BACKUP_FILE="/path/to/backup.dump" SOURCE_DATABASE_URL="..." bash scripts/verify-backup-restore.sh
# ---------------------------------------------------------------------------

DOCKER_CONTAINER="${DOCKER_CONTAINER:-horology-postgres}"
DB_USER="${PGUSER:-horology}"
DB_NAME="${PGDATABASE:-horology}"
MAX_RTO_SECONDS="${MAX_RTO_SECONDS:-1800}" # 30 minutes
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
TEMP_DB="horology_restore_verify_${TIMESTAMP}"
TMP_DIR="$(mktemp -d)"
OWN_DUMP=0

cleanup() {
  local exit_code=$?
  set +e
  if [[ -n "${SOURCE_DATABASE_URL:-}" ]]; then
    ADMIN_URL="${ADMIN_DATABASE_URL:-${SOURCE_DATABASE_URL}}"
    psql "${ADMIN_URL}" -v ON_ERROR_STOP=0 -c "DROP DATABASE IF EXISTS \"${TEMP_DB}\" WITH (FORCE);" >/dev/null 2>&1 || true
  elif docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "${DOCKER_CONTAINER}"; then
    docker exec "${DOCKER_CONTAINER}" psql -U "${DB_USER}" -d postgres -v ON_ERROR_STOP=0 \
      -c "DROP DATABASE IF EXISTS \"${TEMP_DB}\" WITH (FORCE);" >/dev/null 2>&1 || true
  fi
  if [[ "${OWN_DUMP}" -eq 1 ]]; then
    rm -rf "${TMP_DIR}"
  else
    rm -rf "${TMP_DIR}"
  fi
  exit "${exit_code}"
}
trap cleanup EXIT

run_psql_target() {
  local sql="$1"
  if [[ -n "${SOURCE_DATABASE_URL:-}" ]]; then
    local target_url
    target_url="$(node -e "const u = new URL(process.argv[1]); u.pathname = '/' + process.argv[2]; console.log(u.toString());" "${SOURCE_DATABASE_URL}" "${TEMP_DB}")"
    psql "${target_url}" -v ON_ERROR_STOP=1 -At -c "${sql}"
  else
    docker exec -i "${DOCKER_CONTAINER}" psql -U "${DB_USER}" -d "${TEMP_DB}" -v ON_ERROR_STOP=1 -At -c "${sql}"
  fi
}

echo "[1/5] Preparing backup artifact..."
START_EPOCH="$(date +%s)"

if [[ -n "${BACKUP_FILE:-}" ]]; then
  if [[ ! -f "${BACKUP_FILE}" ]]; then
    echo "ERROR: BACKUP_FILE not found: ${BACKUP_FILE}" >&2
    exit 1
  fi
  DUMP_PATH="${BACKUP_FILE}"
  echo "  Using provided backup file: ${DUMP_PATH}"
else
  DUMP_PATH="${TMP_DIR}/horology_${TIMESTAMP}.dump"
  OWN_DUMP=1
  if [[ -n "${SOURCE_DATABASE_URL:-}" ]]; then
    pg_dump --format=custom --no-owner --no-privileges --file="${DUMP_PATH}" "${SOURCE_DATABASE_URL}"
  elif docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "${DOCKER_CONTAINER}"; then
    docker exec "${DOCKER_CONTAINER}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" --format=custom --no-owner --no-privileges > "${DUMP_PATH}"
  else
    echo "ERROR: Provide SOURCE_DATABASE_URL or ensure Docker container '${DOCKER_CONTAINER}' is running." >&2
    exit 1
  fi
  echo "  Created custom-format dump ($(wc -c < "${DUMP_PATH}" | tr -d ' ') bytes)"
fi

echo "[2/5] Creating isolated temporary staging database '${TEMP_DB}'..."
if [[ -n "${SOURCE_DATABASE_URL:-}" ]]; then
  ADMIN_URL="${ADMIN_DATABASE_URL:-${SOURCE_DATABASE_URL}}"
  psql "${ADMIN_URL}" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${TEMP_DB}\";" >/dev/null
else
  docker exec "${DOCKER_CONTAINER}" psql -U "${DB_USER}" -d postgres -v ON_ERROR_STOP=1 \
    -c "CREATE DATABASE \"${TEMP_DB}\";" >/dev/null
fi

echo "[3/5] Restoring dump into '${TEMP_DB}'..."
if [[ -n "${SOURCE_DATABASE_URL:-}" ]]; then
  TARGET_URL="$(node -e "const u = new URL(process.argv[1]); u.pathname = '/' + process.argv[2]; console.log(u.toString());" "${SOURCE_DATABASE_URL}" "${TEMP_DB}")"
  pg_restore --exit-on-error --no-owner --no-privileges --dbname="${TARGET_URL}" "${DUMP_PATH}"
else
  docker exec -i "${DOCKER_CONTAINER}" pg_restore -U "${DB_USER}" -d "${TEMP_DB}" \
    --exit-on-error --no-owner --no-privileges < "${DUMP_PATH}"
fi

echo "[4/5] Running post-restore integrity assertions..."
MIGRATIONS_OK="$(run_psql_target "SELECT COUNT(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;")"
FAILED_MIGRATIONS="$(run_psql_target "SELECT COUNT(*) FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL;")"
CORE_TABLES="$(run_psql_target "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('users','watches','orders','order_items','payment_events','otp_verifications');")"
ORDER_MATH_VIOLATIONS="$(run_psql_target "SELECT COUNT(*) FROM orders WHERE total_paise <> subtotal_paise + shipping_paise + tax_paise;")"
NEGATIVE_STOCK="$(run_psql_target "SELECT COUNT(*) FROM watches WHERE stock_qty < 0;")"

echo "  Applied migrations: ${MIGRATIONS_OK} (failed: ${FAILED_MIGRATIONS})"
echo "  Core tables found: ${CORE_TABLES}/6"
echo "  Order total equation violations: ${ORDER_MATH_VIOLATIONS}"
echo "  Negative stock SKUs: ${NEGATIVE_STOCK}"

for tbl in users watches orders order_items payment_events; do
  CNT="$(run_psql_target "SELECT COUNT(*) FROM ${tbl};")"
  echo "  Row count [${tbl}]: ${CNT}"
done

if [[ "${FAILED_MIGRATIONS}" -ne 0 ]]; then
  echo "ERROR: Found incomplete/failed Prisma migrations in restored database." >&2
  exit 1
fi
if [[ "${CORE_TABLES}" -ne 6 ]]; then
  echo "ERROR: Expected 6 core tables, found ${CORE_TABLES}." >&2
  exit 1
fi
if [[ "${ORDER_MATH_VIOLATIONS}" -ne 0 ]]; then
  echo "ERROR: Order monetary total equation violated in restored database." >&2
  exit 1
fi
if [[ "${NEGATIVE_STOCK}" -ne 0 ]]; then
  echo "ERROR: Negative watch stock detected in restored database." >&2
  exit 1
fi

END_EPOCH="$(date +%s)"
ELAPSED="$((END_EPOCH - START_EPOCH))"
echo "[5/5] Restore drill PASSED in ${ELAPSED}s (RTO target: <= ${MAX_RTO_SECONDS}s). Cleaning up temp DB..."

if [[ "${ELAPSED}" -gt "${MAX_RTO_SECONDS}" ]]; then
  echo "ERROR: Restore exceeded RTO target (${ELAPSED}s > ${MAX_RTO_SECONDS}s)." >&2
  exit 1
fi
