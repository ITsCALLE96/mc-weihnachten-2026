#!/usr/bin/env bash
# Inkrementelle Sicherung des SMP mit restic (Pascal/Leitung 03.11., ersetzt die stündlichen AMP-Vollsicherungen, die die Welt jedes Mal
# komplett lasen und 4 min Lag machten). Läuft als systemd-Dienst mc-restic.service (gedrosselt: IO-Bandbreite, Nice 19, eine CPU),
# ausgelöst von mc-restic.timer. Ablauf: RCON save-off → save-all flush → restic backup → save-on (save-on immer, auch bei Fehler).
# Ohne RCON (Server aus oder RCON noch nicht aktiv) sichert es trotzdem, markiert den Stand aber mit Tag „ohne-save-off“.
# Optionales Argument = zusätzlicher Tag (z. B. start-27-11 für den Startstand, den forget nie löscht).
# Gesichert: SMP-Welt (ohne lss-lod, das ist abgeleitet), Plugin-Daten und -Configs (ohne Prism-/Grim-Datenbanken, die laufend schreiben;
# Prism kommt nachts als Kopie, siehe mc-restic-pflege.sh), gemeinsamer Ordner (LuckPerms, Whitelist, Status). Log: journalctl -u mc-restic
set -uo pipefail
M=/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft
G=/srv/ampdata/mc-netzwerk-geteilt
export RESTIC_REPOSITORY=/srv/ampdata/restic/smp
export RESTIC_PASSWORD_FILE=/root/.config/mc-restic/passwort
export RESTIC_CACHE_DIR=/root/.cache/restic
RCON="/usr/local/sbin/mc-rcon.py $M/server.properties"
tps() { python3 -c "import json;d=json.load(open('$G/status/tps-smp.json'));print(d['tps1m'],d['mspt'],d['spieler'])" 2>/dev/null || echo "?"; }
start=$(date +%s)
echo "Start: TPS/MSPT/Spieler $(tps)"
tag=konsistent
if $RCON save-off >/dev/null 2>&1; then
  trap '$RCON save-on >/dev/null 2>&1 || echo "WARNUNG: save-on fehlgeschlagen – bitte in der Konsole: save-on"' EXIT INT TERM
  echo "save-all flush: $($RCON save-all flush 2>&1 | tr -d '\n' | cut -c1-80)"
else
  tag=ohne-save-off
  echo "WARNUNG: RCON nicht erreichbar – Sicherung ohne save-off (Server läuft weiter normal)"
fi
# TPS während des Laufs mitschreiben
( while sleep 20; do echo "während: TPS/MSPT/Spieler $(tps)"; done ) & mess=$!
restic backup --tag smp --tag "$tag" ${1:+--tag "$1"} --host vm200 \
  --exclude "$M/world/lss-lod" --exclude "$M/plugins/prism/prism.db*" --exclude "$M/plugins/GrimAC/data" \
  --exclude "$M/plugins/*/libs" --exclude "$M/cache" --exclude "$M/libraries" --exclude "$M/versions" --exclude "$M/logs" \
  "$M/world" "$M/plugins" "$M/server.properties" "$M/config" "$M/bukkit.yml" "$M/spigot.yml" "$M/usercache.json" "$M/whitelist.json" "$M/ops.json" \
  "$G" --exclude "$G/status/tps-smp.json" --exclude "$G/status/tps-hub.json"
rc=$?
kill $mess 2>/dev/null
echo "Ende: rc=$rc, $(( $(date +%s) - start )) s, TPS/MSPT/Spieler $(tps)"
exit $rc
