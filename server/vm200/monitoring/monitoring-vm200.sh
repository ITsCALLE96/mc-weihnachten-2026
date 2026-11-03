#!/usr/bin/env bash
# Lastueberwachung fuer das Homelab-Prometheus (LXC 105, 192.168.178.120), Pascal 03.11. Als root auf VM200.
#   (ohne Argument)  node-exporter auf 192.168.178.78:9100, TickScope 2.0.1 in SMP (9101) und Hub (9102), ufw nur von .120.
#                    TickScope laedt erst beim naechsten Neustart von SMP/Hub (nur wenn niemand online ist, neustart-jetzt.sh).
#   test             vorab, aendert nichts Live: Paper 26.3 (Jar der SMP-Instanz) mit nur TickScope im Wegwerf-Container (nice, 2 CPUs,
#                    127.0.0.1:25599/9199), Endpunkt + Metriken + Sammeldauer abfragen, dann alles loeschen
#   pruefen          nach dem Neustart: Endpunkte und die Metriken TPS/MSPT/Spieler abfragen (nur lesend)
set -uo pipefail
IP=192.168.178.78; PROM=192.168.178.120
I=/home/amp/.ampdata/instances
VER=2.0.1; SHA=4b789277f3a72d4b83b44a06ee3f902240d930f491e788659772c22cb9be23a8
URL=https://github.com/gzimbric/TickScope/releases/download/v$VER/TickScope-$VER.jar
abfrage() { curl -s --max-time 5 "http://$IP:$1/metrics"; }
metriken() { abfrage "$1" | grep -E '^(mc_tps|mc_tick_duration_seconds|mc_players_online|mc_tickscope_info)' || echo "  (keine Antwort auf :$1)"; }

holen() { T=$(mktemp); curl -sSL --max-time 60 -o "$T" "$URL"
  [ "$(sha256sum "$T" | cut -d' ' -f1)" = "$SHA" ] || { echo "FEHLER: Pruefsumme falsch"; rm -f "$T"; exit 0; }; echo "TickScope $VER: Pruefsumme ok"; }

if [ "${1:-}" = test ]; then
  M=$I/MinecraftSMP01/Minecraft; D=/srv/ampdata/mc-tickscope-test; J=/usr/lib/jvm/temurin-25-jdk-amd64/bin/java
  holen; rm -rf "$D"; mkdir -p "$D/plugins/TickScope"
  cp -a "$M/paperclip.jar" "$M/libraries" "$M/versions" "$D/"; [ -d "$M/cache" ] && cp -a "$M/cache" "$D/"
  mv "$T" "$D/plugins/TickScope-$VER.jar"
  echo "eula=true" > "$D/eula.txt"
  printf '%s\n' "online-mode=false" "server-ip=127.0.0.1" "server-port=25599" "level-type=minecraft:flat" "view-distance=2" "simulation-distance=2" "max-players=1" "enable-rcon=false" > "$D/server.properties"
  printf '%s\n' 'server-id: "test"' 'bind-address: "127.0.0.1"' 'port: 9199' 'path: "/metrics"' 'auth-token: ""' 'collection-interval-ticks: 100' 'per-world: true' 'entity-types:' '  enabled: true' '  interval-ticks: 600' '  chunks-per-tick: 32' 'exclude-worlds: []' > "$D/plugins/TickScope/config.yml"
  mkfifo "$D/ein"; docker rm -f tickscopetest >/dev/null 2>&1 || true
  nice -n 19 docker run --rm -i --name tickscopetest --cpus 2 --memory 3g --network host -v "$D:$D" -w "$D" --entrypoint $J cubecoders/ampbase:java     -Xms512M -Xmx2G -jar paperclip.jar nogui < "$D/ein" > "$D/konsole.log" 2>&1 &
  exec 3>"$D/ein"; ok=0
  for i in $(seq 180); do grep -q "Done (" "$D/konsole.log" && { ok=1; break; }; sleep 2; done
  if [ $ok = 1 ]; then
    echo "Paper gestartet: $(grep -m1 'Done (' "$D/konsole.log" | sed 's/.*Done/Done/')"; sleep 40
    curl -s --max-time 5 http://127.0.0.1:9199/metrics > "$D/m.txt"
    echo "Metrik-Zeilen: $(grep -vc '^#' "$D/m.txt")"
    grep -E '^(mc_tps|mc_tick_duration_seconds|mc_players_online|mc_tickscope_info|mc_collection_duration_seconds|mc_entity_collection_duration_seconds|mc_collection_failures_total)' "$D/m.txt" || echo "FEHLER: keine Metriken"
    ss -Htln | grep ':9199 ' || true
  else echo "FEHLER: Paper kam nicht hoch"; tail -20 "$D/konsole.log"; fi
  echo "== TickScope im Log:"; grep -i -E "tickscope|exception" "$D/konsole.log" | head -10 || true
  echo "stop" >&3; sleep 15; docker rm -f tickscopetest >/dev/null 2>&1
  cp "$D/konsole.log" /root/mcw-staging/tickscopetest-konsole-$(date +%m%d-%H%M).log; rm -rf "$D"
  echo "ERGEBNIS: $([ $ok = 1 ] && echo 'Test gelaufen, Werte oben' || echo FEHLER)"
  exit 0
fi

if [ "${1:-}" = pruefen ]; then
  echo "== node-exporter :9100"; abfrage 9100 | grep -E '^node_(load1|memory_MemAvailable_bytes) ' || echo "  (keine Antwort)"
  echo "== SMP :9101"; metriken 9101
  echo "== Hub :9102"; metriken 9102
  echo "== ufw"; ufw status | grep -E '910[0-2]' || true
  exit 0
fi

echo "== 1. node-exporter"
if ! dpkg -s prometheus-node-exporter >/dev/null 2>&1; then
  apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends prometheus-node-exporter >/dev/null && echo "installiert" || { echo "FEHLER: apt-get install"; exit 0; }
else echo "schon installiert"; fi
F=/etc/default/prometheus-node-exporter
grep -q "^ARGS=\"--web.listen-address=$IP:9100\"" $F || { cp -p $F $F.vor-mc-$(date +%m%d); sed -i "s|^ARGS=.*|ARGS=\"--web.listen-address=$IP:9100\"|" $F; }
systemctl enable -q prometheus-node-exporter; systemctl restart prometheus-node-exporter; sleep 2
ss -Htln | grep -E ':9100 ' || echo "FEHLER: lauscht nicht"

echo "== 2. ufw (nur Prometheus $PROM)"
ufw status | grep -q "9100,9101,9102/tcp.*$PROM" || ufw allow proto tcp from $PROM to any port 9100,9101,9102 comment 'Prometheus LXC105 (mc-monitoring)'
ufw status | grep -E '910[0-2]' || true

echo "== 3. TickScope $VER"
holen
for x in "MinecraftSMP01 smp 9101" "MinecraftHub01 hub 9102"; do
  set -- $x; P=$I/$1/Minecraft/plugins
  ls $P/TickScope-*.jar 2>/dev/null | grep -v "TickScope-$VER.jar" | xargs -r rm -v
  install -o amp -g amp -m 644 "$T" $P/TickScope-$VER.jar
  mkdir -p $P/TickScope
  if [ ! -f $P/TickScope/config.yml ]; then
    cat > $P/TickScope/config.yml <<KONF
# mc-monitoring 03.11.: nur LAN-IP, ufw laesst nur Prometheus $PROM durch
server-id: "$2"
bind-address: "$IP"
port: $3
path: "/metrics"

auth-token: ""

collection-interval-ticks: 100
per-world: true

entity-types:
  enabled: true
  interval-ticks: 600
  chunks-per-tick: 32

exclude-worlds: []
KONF
  fi
  chown -R amp:amp $P/TickScope
  echo "$1: $(ls $P/TickScope-*.jar), server-id $2, Port $3"
done
rm -f "$T"
echo
echo "TickScope laedt beim naechsten Neustart von SMP und Hub (nur wenn niemand online ist). Danach: dieses Skript mit 'pruefen'."
exit 0
