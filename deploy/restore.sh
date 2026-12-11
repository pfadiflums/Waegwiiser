#!/usr/bin/env bash
# Restores the database (and uploads) from restic. Usage:
#   ./restore.sh              latest snapshot
#   ./restore.sh <snapshot>   a specific one (list them with: restic snapshots)
# Stops the API, keeps the current data as data.before-restore-<time>, starts it again.
set -euo pipefail
cd "$(dirname "$0")"

set -a
# shellcheck source=/dev/null
source ./backup.env
set +a

snapshot="${1:-latest}"
staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT

restic restore "$snapshot" --host waegwiiser --target "$staging"
# restic restores the original absolute paths below the target directory.
db="$(find "$staging" -path '*data/backup/waegwiiser.db' | head -n 1)"
[ -n "$db" ] || { echo "No database in snapshot $snapshot" >&2; exit 1; }
uploads="$(dirname "$(dirname "$db")")/uploads"

docker compose stop api
keep="data.before-restore-$(date +%Y%m%d-%H%M%S)"
cp -a data "$keep"
rm -f data/waegwiiser.db data/waegwiiser.db-wal data/waegwiiser.db-shm
cp "$db" data/waegwiiser.db
if [ -d "$uploads" ]; then
  rm -rf data/uploads
  cp -a "$uploads" data/uploads
fi
chown -R 1000:1000 data
docker compose start api

for _ in $(seq 1 30); do
  if docker compose exec -T api node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"; then
    echo "Restored $snapshot. Previous data kept in deploy/$keep (delete it once all is fine)."
    exit 0
  fi
  sleep 2
done
echo "API is not healthy after the restore. Previous data is in deploy/$keep." >&2
exit 1
