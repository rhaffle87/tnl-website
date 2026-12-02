#!/usr/bin/env bash
# Container database + public-media backup. Requires a protected mongodump YAML.
# Deliberately does not source the application .env or pass credentials in argv.
# Completed DB archives are gzip-compressed despite the historical .archive suffix.
# Media archives use relative entries; restore only into an isolated directory.
set -euo pipefail
umask 077
BACKUP_DIR="${BACKUP_DIR:-/app/backups}"
MEDIA_DIR="${MEDIA_DIR:-/app/backend/media}"
CONFIG_FILE="${MONGO_BACKUP_CONFIG:-/etc/tnl/mongodump.yml}"
DATABASE="${DB_NAME:-tnl}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
WORK_DIR=""
if [[ ! "$DATABASE" =~ ^[A-Za-z0-9_-]+$ || ! "$RETENTION_DAYS" =~ ^[0-9]{1,4}$ ]]; then
    printf '%s\n' '[ERROR] Invalid database name or retention period.' >&2
    exit 1
fi
if (( 10#$RETENTION_DAYS < 1 )); then
    printf '%s\n' '[ERROR] Retention must be at least one day.' >&2
    exit 1
fi
finish() {
    local status=$?
    trap - EXIT
    if [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]]; then
        rm -f -- "$WORK_DIR/database.gz" "$WORK_DIR/media.tar.gz" "$WORK_DIR/dump.log"
        rmdir -- "$WORK_DIR" || printf '%s\n' '[WARN] Private backup staging cleanup failed.' >&2
    fi
    exit "$status"
}
mkdir -p -- "$BACKUP_DIR"
chmod 700 -- "$BACKUP_DIR"
exec 9> "$BACKUP_DIR/.backup.lock"
if ! flock -n 9; then
    printf '%s\n' '[ERROR] Another container backup is running.' >&2
    exit 75
fi
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
if [[ ! -f "$CONFIG_FILE" || -L "$CONFIG_FILE" ]]; then
    printf '%s\n' '[ERROR] A regular non-symlink mongodump config is required.' >&2
    exit 1
fi
read -r owner mode <<< "$(stat -c '%u %a' -- "$CONFIG_FILE")"
if [[ "$owner" != "$EUID" || ! "$mode" =~ ^(400|600)$ ]]; then
    printf '%s\n' '[ERROR] Mongodump config must belong to the executing user with mode 0400 or 0600.' >&2
    exit 1
fi
WORK_DIR=$(mktemp -d "$BACKUP_DIR/.tnl-backup.XXXXXXXX")
if ! mongodump --config="$CONFIG_FILE" --db="$DATABASE" --archive="$WORK_DIR/database.gz" --gzip > "$WORK_DIR/dump.log" 2>&1; then
    printf '%s\n' '[ERROR] Database backup failed; nothing published or rotated.' >&2
    exit 1
fi
if [[ ! -s "$WORK_DIR/database.gz" ]] || ! gzip -t "$WORK_DIR/database.gz" >/dev/null 2>&1; then
    printf '%s\n' '[ERROR] Database backup is empty or invalid.' >&2
    exit 1
fi
if [[ -d "$MEDIA_DIR" ]]; then
    if ! tar -czf "$WORK_DIR/media.tar.gz" -C "$MEDIA_DIR" .; then
        printf '%s\n' '[ERROR] Media backup failed; nothing published or rotated.' >&2
        exit 1
    fi
    if [[ ! -s "$WORK_DIR/media.tar.gz" ]] || ! gzip -t "$WORK_DIR/media.tar.gz" >/dev/null 2>&1; then
        printf '%s\n' '[ERROR] Media archive is empty or invalid.' >&2
        exit 1
    fi
else
    printf '%s\n' '[WARN] Media directory missing; database-only backup.' >&2
fi
STAMP="$(date +%Y%m%d-%H%M%S)-${WORK_DIR##*.}"
chmod 600 -- "$WORK_DIR/database.gz"
mv -- "$WORK_DIR/database.gz" "$BACKUP_DIR/db-$STAMP.archive"
if [[ -f "$WORK_DIR/media.tar.gz" ]]; then
    chmod 600 -- "$WORK_DIR/media.tar.gz"
    mv -- "$WORK_DIR/media.tar.gz" "$BACKUP_DIR/media-$STAMP.tar.gz"
fi
# Rotate only after success; preserve at least three regular archives of each type.
for pattern in 'db-*.archive' 'media-*.tar.gz'; do
    mapfile -d '' -t expired < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name "$pattern" -mtime +"$RETENTION_DAYS" -print0 | sort -z)
    for archive in "${expired[@]}"; do
        mapfile -d '' -t completed < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name "$pattern" -print0)
        (( ${#completed[@]} > 3 )) || break
        [[ "$archive" == "$BACKUP_DIR/db-$STAMP.archive" || "$archive" == "$BACKUP_DIR/media-$STAMP.tar.gz" ]] || rm -f -- "$archive"
    done
done
printf '%s\n' '[SUCCESS] Container backup archives validated and published.'
