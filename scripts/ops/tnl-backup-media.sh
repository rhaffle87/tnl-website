#!/usr/bin/env bash
# /usr/local/bin/tnl-backup-media.sh
# Automated Media & Uploads Backup with 14-day safe rotation for CT 103 (labtnl-app)
set -euo pipefail
umask 077

BACKUP_DIR="/var/backups/tnl/media"
SOURCE_DIR="/opt/tnl/media"
PROM_FILE="/var/lib/prometheus/node-exporter/tnl_backup.prom"
LATEST_LINK="${BACKUP_DIR}/latest.tar.gz"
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
    temporary=$(mktemp "${directory}/.tnl-media-backup.XXXXXXXX") || return 1
    if ! cat > "$temporary" <<EOF
# HELP tnl_backup_last_timestamp_seconds Timestamp of last successful backup in unix epoch seconds
# TYPE tnl_backup_last_timestamp_seconds gauge
tnl_backup_last_timestamp_seconds{type="media",target="ct_103"} ${stamp}
# HELP tnl_backup_size_bytes Size of last successful backup archive in bytes
# TYPE tnl_backup_size_bytes gauge
tnl_backup_size_bytes{type="media",target="ct_103"} ${bytes}
# HELP tnl_backup_success Status of last backup operation (1 = success, 0 = failed)
# TYPE tnl_backup_success gauge
tnl_backup_success{type="media",target="ct_103"} ${success}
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
        publish_metrics 0 || printf '%s\n' '[ERROR] Could not publish media backup failure metric.' >&2
    fi
    if [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]]; then
        rm -f -- "$WORK_DIR/media.tar.gz" "$WORK_DIR/latest"
        rmdir -- "$WORK_DIR" || printf '%s\n' '[WARN] Private staging cleanup failed.' >&2
    fi
    exit "$status"
}

mkdir -p -- "$BACKUP_DIR"
chmod 700 -- "$BACKUP_DIR"
exec 9> "${BACKUP_DIR}/.backup.lock"
if ! flock -n 9; then
    printf '%s\n' '[ERROR] Another media backup is already running.' >&2
    exit 75
fi
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

printf '[%s] Starting media backup from %s\n' "$(date -Iseconds)" "$SOURCE_DIR"

if [[ ! -d "$SOURCE_DIR" ]]; then
    printf '[%s] [ERROR] Source media directory does not exist: %s\n' "$(date -Iseconds)" "$SOURCE_DIR" >&2
    exit 1
fi

WORK_DIR=$(mktemp -d "${BACKUP_DIR}/.tnl-media.XXXXXXXX")
SOURCE_PARENT=$(dirname -- "$SOURCE_DIR")
SOURCE_BASE=$(basename -- "$SOURCE_DIR")

# 1. Stage and archive media directory safely
tar -czf "$WORK_DIR/media.tar.gz" -C "$SOURCE_PARENT" "$SOURCE_BASE"

# 2. Strict Integrity Check
if [[ ! -s "$WORK_DIR/media.tar.gz" ]] || ! tar -tzf "$WORK_DIR/media.tar.gz" > /dev/null 2>&1; then
    printf '[%s] [ERROR] Backup archive is empty or failed tar integrity check.\n' "$(date -Iseconds)" >&2
    exit 1
fi

chmod 600 -- "$WORK_DIR/media.tar.gz"
TIMESTAMP=$(date +"%Y%m%d-%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/tnl-media-${TIMESTAMP}-${WORK_DIR##*.}.tar.gz"
mv -- "$WORK_DIR/media.tar.gz" "$BACKUP_FILE"

# 3. Update 'latest' symlink atomically
ln -s -- "$BACKUP_FILE" "$WORK_DIR/latest"
mv -Tf -- "$WORK_DIR/latest" "$LATEST_LINK"

FILE_SIZE=$(du -h -- "$BACKUP_FILE" | cut -f1)
printf '[%s] [SUCCESS] Media backup verified successfully. Size: %s. Path: %s\n' "$(date -Iseconds)" "$FILE_SIZE" "$BACKUP_FILE"

# 4. Safe 14-day rotation (always preserving at least MIN_KEEP regular files)
mapfile -d '' -t expired < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'tnl-media-*.tar.gz' -mtime +"$MAX_DAYS" -print0 | sort -z)
for archive in "${expired[@]}"; do
    mapfile -d '' -t completed < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'tnl-media-*.tar.gz' -print0)
    (( ${#completed[@]} > MIN_KEEP )) || break
    if [[ "$archive" != "$BACKUP_FILE" ]]; then
        printf '[%s] Pruning expired backup: %s\n' "$(date -Iseconds)" "$archive"
        rm -f -- "$archive"
    fi
done

# 5. Export metrics for Prometheus node_exporter textfile collector
publish_metrics 1
printf '[%s] Media backup operation finished cleanly.\n' "$(date -Iseconds)"
