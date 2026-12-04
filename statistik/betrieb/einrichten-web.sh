#!/usr/bin/env bash
# Statistik-Website IM LXC einrichten oder aktualisieren (als root, mehrfach ausführbar). Docker und git müssen da sein.
# Vorher anlegen:
#   /opt/mc-web/web.env                      BASIS_URL=https://<name>.<tailnet>.ts.net
#                                            DISCORD_CLIENT_ID=…   UPLOAD_HOST=<LAN-Adresse des LXC>   ERLAUBTE_IP=192.168.178.78
#   /opt/mc-web/geheim/discord-client-secret (600, trägt Pascal selbst ein)
#   /opt/mc-web/geheim/upload-schluessel     (600, derselbe wie auf VM200)
# Die Veröffentlichung (tailscale funnel --bg 8080) macht dieses Skript NICHT.
set -euo pipefail
ZIEL=/opt/mc-web
REPO=https://github.com/ITsCALLE96/mc-weihnachten-2026.git
for f in web.env geheim/discord-client-secret geheim/upload-schluessel; do
  [ -s "$ZIEL/$f" ] || { echo "Fehlt: $ZIEL/$f"; exit 1; }
done
mkdir -p "$ZIEL/daten"
chmod 700 "$ZIEL" "$ZIEL/daten" "$ZIEL/geheim"
if [ -d "$ZIEL/repo/.git" ]; then
  git -C "$ZIEL/repo" pull --ff-only --quiet
else
  git clone --quiet --depth 1 --filter=blob:none --sparse "$REPO" "$ZIEL/repo"
  git -C "$ZIEL/repo" sparse-checkout set statistik
fi
echo "Stand: $(git -C "$ZIEL/repo" log -1 --format='%h %s')"
docker compose -f "$ZIEL/repo/statistik/betrieb/web-compose.yml" up -d --force-recreate --quiet-pull
sleep 5
docker compose -f "$ZIEL/repo/statistik/betrieb/web-compose.yml" logs --no-log-prefix --tail 5
echo "Gesund: $(wget -qO- http://127.0.0.1:8080/api/gesund || echo NEIN)"
exit 0
