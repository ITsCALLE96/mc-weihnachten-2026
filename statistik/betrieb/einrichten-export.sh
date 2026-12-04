#!/usr/bin/env bash
# Export für die Statistik-Website auf VM200 einrichten oder aktualisieren (als root, mehrfach ausführbar).
# Voraussetzungen: einrichten.sh (Bestenliste) lief schon, /opt/mc-statistik/export.env enthält STATISTIK_ZIEL=…,
# /opt/mc-statistik/upload-schluessel (600) enthält denselben Schlüssel wie der LXC. Ändert nichts am SMP.
set -euo pipefail
ZIEL=/opt/mc-statistik
[ -f "$ZIEL/export.env" ] || { echo "Fehlt: $ZIEL/export.env (STATISTIK_ZIEL=http://<lxc>:8081/paket)"; exit 1; }
[ -s "$ZIEL/upload-schluessel" ] || { echo "Fehlt: $ZIEL/upload-schluessel"; exit 1; }
git -C "$ZIEL/repo" pull --ff-only --quiet
echo "Stand: $(git -C "$ZIEL/repo" log -1 --format='%h %s')"
mkdir -p "$ZIEL/koepfe"
docker compose --env-file "$ZIEL/export.env" -f "$ZIEL/repo/statistik/betrieb/export-compose.yml" up -d --force-recreate --quiet-pull
sleep 15
docker compose --env-file "$ZIEL/export.env" -f "$ZIEL/repo/statistik/betrieb/export-compose.yml" logs --no-log-prefix --tail 5
# Muss die letzte Zeile bleiben (PowerShell-Pipe hängt CRLF an)
exit 0
