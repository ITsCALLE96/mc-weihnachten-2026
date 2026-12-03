#!/usr/bin/env bash
# Go-Live-Prüfung der Server-Seite (Pascal 03.11.: nach Welt-Reset und Vorgenerieren muss alles wie vorher laufen; Anlass: DimensionControl-
# data.yml überlebte den Reset, Nether/End standen offen). Als root auf VM200, NUR LESEND: Dateien, Logs, Ports, Konsole per RCON
# (Abfragen wie gamerule/datapack list ändern nichts). Ausgabe je Punkt OK / FEHLER / WARN, am Ende die Summe.
# Aufruf: golive-pruefen.sh [vor-start|live]   vor-start (Standard): Stand direkt vor der Eröffnung (Dezember-Termine aktiv, Eröffnung
# noch zu); live: nach der Eröffnung (Eröffnungs-Merker da). Handliste für das Spiel: server/golive-pruefliste.md
set -uo pipefail
MODUS=${1:-vor-start}
I=/home/amp/.ampdata/instances
S=$I/MinecraftSMP01/Minecraft
H=$I/MinecraftHub01/Minecraft
P=$I/MinecraftProxy01/Minecraft
G=/srv/ampdata/mc-netzwerk-geteilt
ok=0; fehler=0; warn=0
OK() { echo "OK      $*"; ok=$((ok+1)); }
FE() { echo "FEHLER  $*"; fehler=$((fehler+1)); }
WA() { echo "WARN    $*"; warn=$((warn+1)); }
pruef() { if eval "$2"; then OK "$1"; else FE "$1"; fi; }    # pruef <text> <bedingung>
zeile() { grep -E -m1 "$2" "$1" 2>/dev/null; }               # erste passende Zeile
wert() { grep -E -m1 "^\s*$2:" "$1" 2>/dev/null | sed -E 's/^[^:]*:\s*//; s/\s+#.*//'; }  # YAML-Wert (erste Fundstelle)
rcon() { /usr/local/sbin/mc-rcon.py "$S/server.properties" "$@" 2>/dev/null; }
# Konsole seit dem letzten Start: AMP-Logs (latest.log rollt um Mitternacht, die .gz wandern um 03:50 ins Archiv)
startlog() { cat "$1"/AMP_Logs/*.log 2>/dev/null | awk '/Loading Paper|Booting up Velocity/{b=""} {b=b $0 ORS} END{printf "%s", b}'; }
LS=$(mktemp); LH=$(mktemp); LP=$(mktemp); trap 'rm -f $LS $LH $LP' EXIT
startlog $I/MinecraftSMP01 > $LS; startlog $I/MinecraftHub01 > $LH; startlog $I/MinecraftProxy01 > $LP

echo "== Server laufen"
for port in 25577 25567 25568; do pruef "Port $port lauscht" "ss -ltn | grep -q ':$port '"; done
pruef "Geyser (Bedrock) UDP 19132 lauscht" "ss -lun | grep -q ':19132 '"
pruef "Voice Chat UDP 24454 (Proxy) lauscht" "ss -lun | grep -q ':24454 '"

echo "== Dimensionen und Termine (SMP)"
dc=$S/plugins/DimensionControl/data.yml
pruef "Nether zu (DimensionControl data.yml)" "grep -qx -- '- nether' '$dc'"
pruef "End zu (DimensionControl data.yml)" "grep -qx -- '- end' '$dc'"
if [ "$MODUS" = vor-start ]; then
  pruef "Termine: aktive-liste = liste (Dezember), SMP" "[ \"\$(wert $S/plugins/Serverwahl/config.yml aktive-liste)\" = liste ]"
  pruef "Termine: aktive-liste = liste (Dezember), Hub" "[ \"\$(wert $H/plugins/Serverwahl/config.yml aktive-liste)\" = liste ]"
  pruef "Termine-Merker leer (kein Dezember-Termin als erledigt)" "[ ! -s $S/plugins/Serverwahl/termine.txt ] && [ ! -s $H/plugins/Serverwahl/termine.txt ]"
  pruef "Eröffnung noch zu (kein smp-offen)" "[ ! -e $G/status/smp-offen ]"
else
  pruef "Eröffnung offen (smp-offen da)" "[ -e $G/status/smp-offen ]"
fi
l=$(zeile $LS 'Termine \(')
[ -n "$l" ] && OK "Termine geladen: ${l##*]: }" || FE "Termine-Zeile fehlt im SMP-Log"

echo "== serverwahl"
pruef "Jar in Hub und SMP gleich" "[ \"\$(sha1sum < $S/plugins/serverwahl-1.0.0.jar)\" = \"\$(sha1sum < $H/plugins/serverwahl-1.0.0.jar)\" ]"
for d in SMP:$LS Hub:$LH; do n=${d%%:*}; f=${d#*:}
  pruef "$n: serverwahl ohne Fehler geladen" "grep -q 'Enabling Serverwahl' $f && ! grep -E -q 'Error occurred while enabling Serverwahl|NoClassDefFoundError' $f"
  pruef "$n: TPS-Wächter läuft" "grep -q 'TPS-Wächter' $f"
done
pruef "Letzter Server: wechsel-sekunden 3 (Hub)" "[ \"\$(wert $H/plugins/Serverwahl/config.yml wechsel-sekunden)\" = 3 ]"
pruef "Tode in der Tab-Liste an (SMP)" "grep -qx 'tode-in-tab: true' $S/plugins/Serverwahl/config.yml"
pruef "Bestenliste im Hub geladen" "grep -q 'Bestenliste:' $LH"
pruef "Clans an (Hub)" "grep -q 'Clan/Team: an' $LH"
pruef "Winter-Generierung an (SMP)" "sed -n '/^winter-generierung:/,/^[a-z]/p' $S/plugins/Serverwahl/config.yml | grep -qx '  aktiv: true'"
for s in smp hub; do
  pruef "TPS-Status $s frisch (< 2 min)" "python3 -c \"import json,time,sys;d=json.load(open('$G/status/tps-$s.json'));sys.exit(0 if time.time()*1000-d['zeit']<120000 else 1)\""
done
pruef "Bestenlisten-Datei vorhanden" "[ -s $G/bestenliste/bestenliste.json ]"
pruef "Neustart-Ansage aus (Option, kein Block in der Config)" "! grep -q '^neustart-ansage:' $S/plugins/Serverwahl/config.yml || sed -n '/^neustart-ansage:/,/^[a-z]/p' $S/plugins/Serverwahl/config.yml | grep -qx '  aktiv: false'"

echo "== LuckPerms"
for d in SMP:$S Hub:$H; do n=${d%%:*}; y=${d#*:}/plugins/LuckPerms
  pruef "$n: yaml-storage ist Bind-Mount (watch-files wirkt)" "mountpoint -q $y/yaml-storage"
  pruef "$n: watch-files true, sync-minutes 5" "grep -qx 'watch-files: true' $y/config.yml && grep -qx 'sync-minutes: 5' $y/config.yml"
  pruef "$n: Präfix-Stack (meta-formatting)" "grep -q 'highest_on_track_rollen' $y/config.yml"
done
pruef "Track rollen vorhanden" "[ -s $G/luckperms/tracks/rollen.yml ]"
pruef "Gruppe admin mit Präfix" "grep -q 'ADMIN' $G/luckperms/groups/admin.yml"

echo "== Whitelist-API (Hub)"
pruef "API lauscht auf 192.168.178.78:8765" "ss -ltn | grep -q '192.168.178.78\]*:8765 '"
l=$(grep 'erlaubt von' $LH | tail -1)
[[ "$l" == *"erlaubt von [192.168.178.22]"* ]] && OK "API nur vom Bot-Host" || FE "API-Freigabe unerwartet: ${l##*]: }"
pruef "discord.json lesbar" "python3 -c \"import json;json.load(open('$G/whitelist/discord.json'))\""
pruef "Keine Test-Einträge (9000…) in discord.json" "! grep -q '\"9000000000000000' $G/whitelist/discord.json"

echo "== LSS (SMP)"
L=$S/plugins/LodServerSupport/lss-server-config.yaml
pruef "LSS generation aus" "sed -n '/^generation:/,/^[a-z]/p' $L | grep -q 'enabled: false'"
pruef "LSS Bandbreite 0.5 / 2 MiB/s" "grep -q 'per_player_mib_per_second: 0.5' $L && grep -q 'global_mib_per_second: 2 ' $L"
pruef "LSS Radius 256 / 64 / 128" "grep -q '\"minecraft:overworld\": 256' $L && grep -q '\"minecraft:the_nether\": 64' $L && grep -q '\"minecraft:the_end\": 128' $L"

echo "== Grim und Paper (SMP)"
J=$(mktemp -d); (cd "$J" && unzip -q -o $S/plugins/grimac-bukkit-*.jar config/en.yml 2>/dev/null)
if [ -f "$J/config/en.yml" ]; then
  pruef "Grim config.yml = Grim-Standard" "diff -q <(grep -v '^\s*#' $J/config/en.yml | grep -v '^\s*$') <(grep -v '^\s*#' $S/plugins/GrimAC/config.yml | grep -v '^\s*$') >/dev/null"
else WA "Grim-Standard nicht aus dem Jar lesbar"; fi
rm -rf "$J"
pruef "Grim: Post/RotationPlace nur Log (Gruppe Leise)" "grep -q '^  Leise:' $S/plugins/GrimAC/punishments.yml"
pruef "Grim: grim.exempt nicht in der Gruppe default" "! grep -q 'grim.exempt' $G/luckperms/groups/default.yml"
pruef "Paper: update-equipment-on-player-actions false (Speer-Swap)" "grep -q '^  update-equipment-on-player-actions: false' $S/config/paper-global.yml"
pruef "Anti-Xray lava-obscures true (Overworld)" "grep -q '^    lava-obscures: true' $S/config/paper-world-defaults.yml"
nf=$S/world/dimensions/minecraft/the_nether/paper-world.yml
if [ -f "$nf" ]; then pruef "Anti-Xray lava-obscures true (Nether)" "grep -q '^    lava-obscures: true' $nf"; else WA "Nether-paper-world.yml fehlt (neue Welt?) – anti-xray-setzen.py nach dem ersten Start"; fi

echo "== Spielregeln und Datapacks (SMP, per RCON)"
if rcon list >/dev/null; then
  g=$(rcon "execute in minecraft:overworld run gamerule max_snow_accumulation_height")
  [[ "$g" == *" 2"* || "$g" == *"set to: 2"* ]] && OK "max_snow_accumulation_height = 2" || FE "max_snow_accumulation_height: $g"
  g=$(rcon "execute in minecraft:overworld run gamerule players_sleeping_percentage")
  [[ "$g" == *"25"* ]] && OK "players_sleeping_percentage = 25" || FE "players_sleeping_percentage: $g"
  g=$(rcon "execute in minecraft:overworld run difficulty")
  [[ "$g" == *"Normal"* ]] && OK "Schwierigkeit Normal" || FE "Schwierigkeit: $g"
else
  WA "RCON nicht erreichbar – Spielregeln/Datapacks bitte von Hand (Handliste)"
fi

# Ziel „tode“ in der Tab-Liste (serverwahl legt es an): aus scoreboard.dat, weil RCON lange Listen kürzt
pruef "Ziel tode angelegt (scoreboard.dat)" "python3 -c \"import gzip,sys;d=gzip.open('$S/world/data/minecraft/scoreboard.dat').read();sys.exit(0 if bytes([0,4])+b'tode' in d else 1)\""
# Datapacks: die RCON-Liste wird gekürzt, deshalb aus level.dat (Liste DataPacks.Enabled, wird beim Speichern geschrieben)
for p in winter-weihnachten leitfaden weihnachtsinsel insel wanderhaendler-rabatt; do
  pruef "Datapack $p aktiv (level.dat)" "python3 -c \"import gzip,sys;d=gzip.open('$S/world/level.dat').read();i=d.find(b'Enabled');j=d.find(b'Disabled');seg=d[i:j] if 0<=i<j else d[i:];sys.exit(0 if b'file/$p' in seg else 1)\""
done
echo "== DiscordSRV und Voice Chat"
for n in SMP01 Hub01; do d=$I/Minecraft$n; f=$([ $n = SMP01 ] && echo $LS || echo $LH)
  pruef "$n: DiscordSRV geladen (Verbindung: Handliste, #mc-chat)" "grep -q 'Enabling DiscordSRV' $f && ! grep -q -i -E 'DiscordSRV.*(invalid token|failed to connect|Disabling DiscordSRV)' $f"
  pruef "$n: DiscordSRV-Token 600 und Ordner aus der AMP-Sicherung ausgenommen" "[ \"\$(stat -c %a $d/Minecraft/plugins/DiscordSRV/.token 2>/dev/null)\" = 600 ] && grep -qx 'plugins|DiscordSRV' $d/backupExclusions.conf"
  pruef "$n: Voice-Chat-Server gestartet" "grep -q 'Voice chat server started' $f"
done
pruef "Proxy: Geyser geladen" "grep -q -i 'Loaded plugin geyser' $LP && ! grep -q -i -E 'geyser.*(exception|failed to start)' $LP"

echo "== Sicherung und Überwachung"
pruef "restic-Timer aktiv" "systemctl is-active -q mc-restic.timer && systemctl is-active -q mc-restic-pflege.timer"
export RESTIC_REPOSITORY=/srv/ampdata/restic/smp RESTIC_PASSWORD_FILE=/root/.config/mc-restic/passwort RESTIC_CACHE_DIR=/root/.cache/restic
js=$(restic snapshots --tag smp --latest 1 --json 2>/dev/null)
alter=$(python3 -c "import json,sys,datetime as d;s=json.loads(sys.argv[1]);t=d.datetime.fromisoformat(s[-1]['time'][:26]+s[-1]['time'][-6:]) if s else None;print(int((d.datetime.now(d.timezone.utc)-t).total_seconds()/60) if t else 99999)" "$js" 2>/dev/null || echo 99999)
[ "$alter" -lt 90 ] && OK "letzter restic-Stand vor $alter min" || FE "letzter restic-Stand zu alt oder fehlt ($alter min)"
if [ "$MODUS" = live ]; then
  pruef "Startstand start-27-11 vorhanden" "restic snapshots --tag start-27-11 --json 2>/dev/null | grep -q '\"id\"'"
fi
pruef "letzte Wiederherstellungs-Probe OK und < 8 Tage" "[ -f $G/status/restic-restore.json ] && python3 -c \"import json,time,sys;d=json.load(open('$G/status/restic-restore.json'));sys.exit(0 if d['ok'] and time.time()-d['zeit']<8*86400 else 1)\""
pruef "AMP-Zeitplan „Sicherung stündlich“ im SMP aus" "python3 -c \"import json,sys;d=json.load(open('$I/MinecraftSMP01/scheduleTimes.json'));sys.exit(0 if all(v['EnabledState']==0 for v in d.values() if 'Sicherung' in v['Name']) else 1)\""
pruef "Cron mc-neustart (täglicher Neustart) aus" "! grep -q '^0 4 ' /etc/cron.d/mc-neustart"
pruef "/srv/ampdata unter 85 %" "[ \$(df --output=pcent /srv/ampdata | tail -1 | tr -dc 0-9) -lt 85 ]"
echo "   (Healthcheck läuft auf dem Proxmox-Host: dort tail -3 /var/log/mc-healthcheck.log – Zeilen ok/tps/speicher ohne „nicht lesbar“)"

echo
echo "SUMME: $ok OK, $fehler FEHLER, $warn WARN  (Modus $MODUS)"
exit 0
