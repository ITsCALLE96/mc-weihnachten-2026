#!/usr/bin/env bash
# Wiederherstellungs-Probe der restic-Sicherung (Leitung 03.11.: erst danach gilt die Umstellung als fertig). Als root auf VM200, nur lesend
# gegenüber Live: stellt den jüngsten SMP-Stand in eine Wegwerfkopie unter /srv/ampdata/restictest-<zeit> wieder her, startet dort ein
# Paper 26.3 (Jar/Bibliotheken der SMP-Instanz) im Wegwerf-Container (nice, 2 CPUs, 4 GB, nur 127.0.0.1:25598, ohne Plugins) und prüft,
# dass die Welt lädt. Danach Container und Kopie weg, Log bleibt unter /root/mcw-staging/restictest-konsole-*.log. Zeitgrenze 8 min.
# Ergebnis zusätzlich in /srv/ampdata/mc-netzwerk-geteilt/status/restic-restore.json (für Alarm). Wöchentlich per mc-restic-probe.timer (Mi 05:00).
set -uo pipefail
M=/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft
export RESTIC_REPOSITORY=/srv/ampdata/restic/smp RESTIC_PASSWORD_FILE=/root/.config/mc-restic/passwort RESTIC_CACHE_DIR=/root/.cache/restic
D=/srv/ampdata/restictest-$(date +%m%d-%H%M%S)   # nicht /root: die Systemplatte hat zu wenig Platz für die Welt
ST=/srv/ampdata/mc-netzwerk-geteilt/status/restic-restore.json
ergebnis() {  # Status für Alarm/Auswertung: {"zeit":…, "ok":true/false, "text":…}
  python3 -c "import json,sys,time;json.dump({'zeit':int(time.time()),'ok':sys.argv[1]=='1','text':sys.argv[2]},open(sys.argv[3],'w'))" "$1" "$2" "$ST" 2>/dev/null || true
}
frei=$(df --output=avail -B1G /srv/ampdata | tail -1 | tr -dc 0-9)
welt=$(du -s -BG --exclude=lss-lod /home/amp/.ampdata/instances/MinecraftSMP01/Minecraft/world | cut -f1 | tr -dc 0-9)
[ "$frei" -gt $(( welt * 2 )) ] || { echo "Abbruch: zu wenig Platz auf /srv/ampdata ($frei GB frei, Welt $welt GB)"; ergebnis 0 "zu wenig Platz"; exit 0; }
J=/usr/lib/jvm/temurin-25-jdk-amd64/bin/java
mkdir -p "$D"
echo "== restic check (Metadaten) und jüngster Stand"
restic check 2>&1 | tail -2
restic snapshots --tag smp --compact | tail -3
echo "== Wiederherstellen (nur Welt und server.properties)"
nice -n 19 restic restore latest --tag smp --target "$D/r" --include "$M/world" --include "$M/server.properties" 2>&1 | tail -2
W="$D/r$M/world"
[ -f "$W/level.dat" ] || { echo "FEHLER: level.dat fehlt in der Wiederherstellung"; rm -rf "$D"; ergebnis 0 "level.dat fehlt"; exit 0; }
echo "Regionen live: $(ls $M/world/dimensions/minecraft/overworld/region | wc -l), wiederhergestellt: $(ls $W/dimensions/minecraft/overworld/region | wc -l), Größe $(du -sh "$W" | cut -f1)"
mkdir -p "$D/srv"; mv "$W" "$D/srv/world"; rm -rf "$D/r"
cp -a "$M/paperclip.jar" "$M/libraries" "$M/versions" "$D/srv/"; [ -d "$M/cache" ] && cp -a "$M/cache" "$D/srv/"
echo "eula=true" > "$D/srv/eula.txt"
printf '%s\n' "online-mode=false" "server-ip=127.0.0.1" "server-port=25598" "level-name=world" "view-distance=2" "simulation-distance=2" "max-players=1" "enable-rcon=false" > "$D/srv/server.properties"
rm -f "$D/srv/world/session.lock"
mkfifo "$D/ein"
docker rm -f restictest >/dev/null 2>&1 || true
nice -n 19 docker run --rm -i --name restictest --cpus 2 --memory 4g --network host -v "$D/srv:$D/srv" -w "$D/srv" --entrypoint $J cubecoders/ampbase:java \
  -Xms1G -Xmx3G -jar paperclip.jar nogui < "$D/ein" > "$D/konsole.log" 2>&1 &
exec 3>"$D/ein"
ok=0
for i in $(seq 240); do grep -q "Done (" "$D/konsole.log" && { ok=1; break; }; sleep 2; done
if [ "$ok" = 1 ]; then echo "Paper mit wiederhergestellter Welt gestartet: $(grep -m1 'Done (' "$D/konsole.log" | sed 's/.*Done/Done/')"; else echo "FEHLER: Paper kam nicht hoch"; tail -20 "$D/konsole.log"; fi
echo "stop" >&3; sleep 15; docker rm -f restictest >/dev/null 2>&1
echo "== Auffälligkeiten im Log:"; { grep -i -E "exception|corrupt|failed to (read|load)|error" "$D/konsole.log" | grep -v -i "resource ?pack" | head -8 || true; }
cp "$D/konsole.log" /root/mcw-staging/restictest-konsole-$(date +%m%d-%H%M).log
rm -rf "$D"
echo "ERGEBNIS: $([ $ok = 1 ] && echo 'Wiederherstellung OK (Welt lädt)' || echo 'FEHLER')"
ergebnis "$ok" "$([ $ok = 1 ] && echo 'Welt lädt' || echo 'Paper kam nicht hoch')"
exit 0
