#!/usr/bin/env bash
# Daily authenticated MongoDB backup for CT 116. Never put credentials in argv.
set -euo pipefail
umask 077

BACKUP_DIR="${TNL_BACKUP_DIR:-/var/backups/tnl/db}"
PROM_FILE="${TNL_BACKUP_METRICS_FILE:-/var/lib/prometheus/node-exporter/tnl_backup.prom}"
CONFIG_FILE="${MONGO_BACKUP_CONFIG:-/etc/tnl/mongodump.yml}"
DATABASE="tnl"
LATEST_LINK="${BACKUP_DIR}/latest.archive.gz"
MIN_KEEP=3
MAX_DAYS=14
WORK_DIR=""

publish_metrics() {
    local success="$1" stamp=0 bytes=0 temporary directory metadata
    directory=$(dirname -- "$PROM_FILE")
    if [[ ! -d "$directory" ]]; then
        mkdir -p -- "$directory" && chmod 755 -- "$directory" || return 1
    fi
    if [[ -s "$LATEST_LINK" ]]; then
        metadata=$(stat -Lc '%Y %s' -- "$LATEST_LINK") || return 1
        read -r stamp bytes <<< "$metadata" || return 1
    fi
    temporary=$(mktemp "${directory}/.tnl-backup.XXXXXXXX") || return 1
    if ! cat > "$temporary" <<EOF
# HELP tnl_backup_last_timestamp_seconds Timestamp of last successful backup
# TYPE tnl_backup_last_timestamp_seconds gauge
tnl_backup_last_timestamp_seconds{type="mongodb",target="ct_116"} ${stamp}
# HELP tnl_backup_size_bytes Size of last successful backup archive
# TYPE tnl_backup_size_bytes gauge
tnl_backup_size_bytes{type="mongodb",target="ct_116"} ${bytes}
# HELP tnl_backup_success Status of the last attempted backup
# TYPE tnl_backup_success gauge
tnl_backup_success{type="mongodb",target="ct_116"} ${success}
EOF
    then
        rm -f -- "$temporary"
        return 1
    fi
    if ! { chmod 644 -- "$temporary" && mv -f -- "$temporary" "$PROM_FILE"; }; then
        rm -f -- "$temporary"
        return 1
    fi
}

finish() {
    local status=$?
    trap - EXIT
    if (( status != 0 )); then
        publish_metrics 0 || printf '%s\n' '[ERROR] Could not publish backup failure metric.' >&2
    fi
    if [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]]; then
        rm -f -- "$WORK_DIR/archive.gz" "$WORK_DIR/dump.log" "$WORK_DIR/latest"
        rmdir -- "$WORK_DIR" || printf '%s\n' '[WARN] Private staging cleanup failed.' >&2
    fi
    exit "$status"
}

mkdir -p -- "$BACKUP_DIR"
chmod 700 -- "$BACKUP_DIR"
# systemd serializes the timer; flock also protects direct/manual invocations.
exec 9> "${BACKUP_DIR}/.backup.lock"
if ! flock -n 9; then
    printf '%s\n' '[ERROR] Another database backup is already running.' >&2
    exit 75
fi
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ ! -f "$CONFIG_FILE" || -L "$CONFIG_FILE" ]]; then
    printf '%s\n' '[ERROR] A regular, non-symlink mongodump config file is required.' >&2
    exit 1
fi
read -r config_owner config_mode <<< "$(stat -c '%u %a' -- "$CONFIG_FILE")"
if [[ "$config_owner" != "$EUID" || ! "$config_mode" =~ ^(400|600)$ ]]; then
    printf '%s\n' '[ERROR] Mongodump config must be owned by the service user with mode 0400 or 0600.' >&2
    exit 1
fi

WORK_DIR=$(mktemp -d "${BACKUP_DIR}/.tnl-db.XXXXXXXX")
# Tool output can contain a URI. Keep it private and emit only fixed diagnostics.
if ! mongodump --config="$CONFIG_FILE" --db "$DATABASE" --gzip --archive="$WORK_DIR/archive.gz" > "$WORK_DIR/dump.log" 2>&1; then
    if grep -Eiq 'unauthorized|authentication failed|not authorized' "$WORK_DIR/dump.log"; then
        printf '%s\n' '[ERROR] MongoDB authorization failed; review the protected backup configuration and account privileges.' >&2
    else
        printf '%s\n' '[ERROR] Mongodump failed; no new backup was published.' >&2
    fi
    exit 1
fi
if [[ ! -s "$WORK_DIR/archive.gz" ]] || ! gzip -t "$WORK_DIR/archive.gz" >/dev/null 2>&1; then
    printf '%s\n' '[ERROR] Backup archive is empty or failed gzip verification.' >&2
    exit 1
fi
chmod 600 -- "$WORK_DIR/archive.gz"
TIMESTAMP=$(date +'%Y%m%d-%H%M%S')
BACKUP_FILE="${BACKUP_DIR}/tnl-db-${TIMESTAMP}-${WORK_DIR##*.}.archive.gz"
mv -- "$WORK_DIR/archive.gz" "$BACKUP_FILE"
# Rename replaces the pointer atomically on the same filesystem.
ln -s -- "$BACKUP_FILE" "$WORK_DIR/latest"
mv -Tf -- "$WORK_DIR/latest" "$LATEST_LINK"

# Rotate only completed regular archives, preserving at least three. Paths are
# NUL-delimited and the lock covers recount/deletion; partial dumps never count.
mapfile -d '' -t expired < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'tnl-db-*.archive.gz' -mtime +"$MAX_DAYS" -print0 | sort -z)
for archive in "${expired[@]}"; do
    mapfile -d '' -t completed < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'tnl-db-*.archive.gz' -print0)
    (( ${#completed[@]} > MIN_KEEP )) || break
    [[ "$archive" == "$BACKUP_FILE" ]] || rm -f -- "$archive"
done
publish_metrics 1
printf '[SUCCESS] Database backup verified: %s bytes.\n' "$(stat -c %s -- "$BACKUP_FILE")"
