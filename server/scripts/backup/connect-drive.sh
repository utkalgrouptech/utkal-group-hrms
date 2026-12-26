#!/bin/bash
# Connects the daily backup to a Google Drive. Run it once on the live server:
#   sudo bash connect-drive.sh
# It asks for a sign-in code made on a computer with a browser, and for a
# password that locks the files before they leave this server. Without that
# password the copies on the Drive cannot be opened, so keep it somewhere safe,
# away from this server.
set -euo pipefail
umask 077
[ "$(id -u)" = 0 ] || { echo "Please run this with sudo" >&2; exit 1; }
command -v rclone > /dev/null || { apt-get update -q && apt-get install -yq rclone; }

CONF=/etc/hrms-backup/rclone.conf
mkdir -p "$(dirname "$CONF")"
if [ -f "$CONF" ]; then echo "Already connected. To start again, remove $CONF first."; exit 1; fi

echo "On your own computer, run:   rclone authorize drive drive.file"
echo "Sign in with the Google account that keeps the backups, then paste the code it prints."
read -rsp "Code: " TOKEN; echo
read -rsp "Password to lock the backups (at least 12 characters): " PASSWORD; echo
read -rsp "The same password again: " AGAIN; echo
[ "$PASSWORD" = "$AGAIN" ] || { echo "The passwords are not the same" >&2; exit 1; }
[ "${#PASSWORD}" -ge 12 ] || { echo "The password is too short" >&2; exit 1; }

# "drive.file" lets the server see only the files it puts there itself.
{
  printf '[drive]\ntype = drive\nscope = drive.file\ntoken = %s\n\n' "$TOKEN"
  printf '[locked]\ntype = crypt\nremote = drive:HRMS-Backups\npassword = %s\n' "$(printf %s "$PASSWORD" | rclone obscure -)"
} > "$CONF.part"
rclone --config "$CONF.part" mkdir locked:
mv "$CONF.part" "$CONF"
echo "Connected. Making a backup now to test it..."
/usr/local/sbin/hrms-backup
rclone --config "$CONF" lsf locked:
