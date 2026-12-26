#!/bin/bash
# Daily backup of the live database and uploaded documents.
# Installed as /usr/local/sbin/hrms-backup and started by hrms-backup.timer.
# Keeps the last 14 days in /var/backups/hrms/daily, readable only by root.
set -euo pipefail
umask 077

APP=${HRMS_APP:-/opt/hrms/server}
DIR=${HRMS_BACKUP_DIR:-/var/backups/hrms/daily}
KEEP_DAYS=14

mkdir -p "$DIR"
NAME=$(date +%F-%H%M)
WORK="$DIR/.$NAME.part"
trap 'rm -rf -- "$WORK"' EXIT
mkdir "$WORK"

URI=$(sed -n 's/^MONGODB_URI=//p' "$APP/.env" | tr -d '"\r')
[ -n "$URI" ] || { echo "MONGODB_URI is missing in $APP/.env" >&2; exit 1; }

mongodump --quiet --uri "$URI" --archive="$WORK/db.gz" --gzip
tar -czf "$WORK/uploads.tgz" -C "$APP" uploads

# Check both files before trusting them.
gzip -t "$WORK/db.gz"
tar -tzf "$WORK/uploads.tgz" > /dev/null

mv "$WORK" "$DIR/$NAME"

# Only after today's backup is complete, delete the ones that are too old.
find "$DIR" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +"$KEEP_DAYS" -exec rm -rf -- {} +
echo "Backup saved: $DIR/$NAME ($(du -sh "$DIR/$NAME" | cut -f1))"

# A copy away from this server, once connect-drive.sh has been run. The files are
# locked with a password before they leave. Kept for 60 days there.
CONF=${HRMS_BACKUP_DRIVE:-/etc/hrms-backup/rclone.conf}
if [ -f "$CONF" ]; then
  rclone --config "$CONF" copy "$DIR/$NAME" "locked:$NAME"
  rclone --config "$CONF" cryptcheck "$DIR/$NAME" "locked:$NAME" --one-way
  rclone --config "$CONF" delete locked: --min-age 60d
  rclone --config "$CONF" rmdirs locked: --leave-root
  echo "Copied to Google Drive: $NAME"
else
  echo "Not copied off this server: Google Drive is not connected"
fi
