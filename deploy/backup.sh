#!/usr/bin/env bash
# Nightly backup: consistent SQLite snapshot + uploads → restic (encrypted, off-site).
# Runs on the VPS host from cron (see RUNBOOK.md). Needs: docker, restic, curl.
set -euo pipefail
cd "$(dirname "$0")"

set -a
# shellcheck source=/dev/null
source ./backup.env
set +a

ping() { [ -n "${HEALTHCHECK_URL:-}" ] && curl -fsS -m 10 --retry 3 "$HEALTHCHECK_URL$1" >/dev/null || true; }
trap 'ping /fail' ERR
ping /start

# 1. Snapshot via the SQLite online backup API, inside the running container. Never copy the
#    live database file: with WAL it can be inconsistent.
docker compose exec -T api node scripts/backup-db.ts /data/backup/waegwiiser.db

# 2. Off-site, encrypted. Only the snapshot and the uploads, not the live database files.
paths=(data/backup)
[ -d data/uploads ] && paths+=(data/uploads)
restic backup --host waegwiiser --tag nightly "${paths[@]}"

# 3. Retention: 14 daily, 8 weekly, 12 monthly.
restic forget --host waegwiiser --tag nightly --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --prune

# 4. On Sundays, read back a sample of the data to catch silent corruption.
if [ "$(date +%u)" = 7 ]; then
  restic check --read-data-subset=10%
fi

ping ""
echo "Backup finished $(date -Is)"
