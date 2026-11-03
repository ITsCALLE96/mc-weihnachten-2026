#!/usr/bin/env bash
# Nächtliche Pflege der restic-Sicherung (03.11.): Prism-Datenbank als konsistente Kopie sichern (SQLite-Backup-API, läuft im laufenden
# Server ohne Sperre), alte Stände ausdünnen (48 stündliche, 14 tägliche; der Startstand mit Tag start-27-11 bleibt immer) und aufräumen (prune), sonntags zusätzlich restic check.
# Dienst mc-restic-pflege.service (gleiche Drossel wie die Sicherung), Timer 04:30. Log: journalctl -u mc-restic-pflege
set -uo pipefail
M=/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft
export RESTIC_REPOSITORY=/srv/ampdata/restic/smp
export RESTIC_PASSWORD_FILE=/root/.config/mc-restic/passwort
export RESTIC_CACHE_DIR=/root/.cache/restic
K=/srv/ampdata/restic/prism-kopie
mkdir -p "$K"
if python3 -c "
import sqlite3, sys
q = sqlite3.connect('file:$M/plugins/prism/prism.db?mode=ro', uri=True)
z = sqlite3.connect('$K/prism.db')
q.backup(z)
z.close(); q.close()
"; then
  restic backup --tag prism --host vm200 "$K/prism.db" && rm -f "$K/prism.db"
else
  echo "WARNUNG: Prism-Kopie fehlgeschlagen"
fi
restic forget --host vm200 --tag smp --keep-hourly 48 --keep-daily 14 --keep-tag start-27-11
restic forget --host vm200 --tag prism --keep-daily 14
restic prune
[ "$(date +%u)" = 7 ] && restic check
restic snapshots --compact | tail -5
df -h /srv/ampdata | tail -1
exit 0
