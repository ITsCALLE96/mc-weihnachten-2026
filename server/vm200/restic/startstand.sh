#!/usr/bin/env bash
# Startstand zum Go-Live (Leitung 03.11.): direkt nach Welt-Reset und Vorgenerieren einen restic-Stand mit Tag start-27-11, den die Pflege
# nie löscht (--keep-tag start-27-11). Als root auf VM200, niemand online, SMP läuft (RCON für save-off/flush). Ungedrosselt, weil niemand spielt.
# Danach auf dem PROXMOX-HOST die vzdump von VM200, nur lokal und geschützt (siehe Ausgabe unten). Kein Neustart.
set -uo pipefail
export RESTIC_REPOSITORY=/srv/ampdata/restic/smp RESTIC_PASSWORD_FILE=/root/.config/mc-restic/passwort RESTIC_CACHE_DIR=/root/.cache/restic
n=$(python3 -c "import json;print(json.load(open('/srv/ampdata/mc-netzwerk-geteilt/status/tps-smp.json'))['spieler'])" 2>/dev/null || echo "?")
[ "$n" = 0 ] || { echo "Abbruch: Spieler online ($n) – Startstand nur ohne Spieler"; exit 0; }
systemctl stop mc-restic.timer   # kein stündlicher Lauf dazwischen
/usr/local/sbin/mc-restic-sicherung.sh start-27-11
systemctl start mc-restic.timer
# Falls die installierte Sicherung das Argument nicht kennt (27.11. war so): Tag nachtragen
restic snapshots --tag start-27-11 --json | grep -q short_id || restic tag --add start-27-11 latest --host vm200 --tag smp
restic snapshots --tag start-27-11 --compact | tail -3
echo
echo "Jetzt auf dem Proxmox-Host (192.168.178.200) – vzdump nur lokal, geschützt gegen keep-daily:"
echo "  vzdump 200 --storage backup-lvm --mode snapshot --compress zstd --protected 1 --notes-template 'Startstand 27.11. nach Vorgenerierung'"
exit 0
