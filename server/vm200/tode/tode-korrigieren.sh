#!/bin/bash
# Statistik "Tode" einzelner Spieler korrigieren (Hub- und Discord-Bestenliste). Auf VM200 als root.
# Spielerliste (nicht im Repo): je Zeile "Name UUID alt neu", Standard $S/tode-spieler.txt
# Nur fuer Spieler, die gerade offline sind, kein Neustart. Probelauf: DRY=1   Zurueck: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}; PY=${PY:-python3}; WARTE=${WARTE:-25}
M=${M:-/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft}
S=${S:-/root/mcw-staging}
BL=${BL:-/srv/ampdata/mc-netzwerk-geteilt/bestenliste/bestenliste.json}
rc() { ${RCON:-python3 /usr/local/sbin/mc-rcon.py $M/server.properties} "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g'; }
# setze Datei erwartet neu [probe]: aendert nur, wenn der erwartete Stand da ist
setze() { $PY - "$@" <<'EOF'
import json, sys
datei, alt, neu = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
d = json.load(open(datei, encoding='utf-8'))
c = d['stats']['minecraft:custom']
ist = c.get('minecraft:deaths', 0)
if ist == neu:
    print('schon %d, nichts zu tun' % neu); sys.exit(0)
if ist != alt:
    print('FEHLER: Stand ist %d statt %d, nichts geaendert' % (ist, alt)); sys.exit(0)
if len(sys.argv) > 4:
    print('wuerde %d -> %d' % (alt, neu)); sys.exit(0)
c['minecraft:deaths'] = neu
text = json.dumps(d, separators=(',', ':'))
open(datei, 'w', encoding='utf-8').write(text)
print('%d -> %d' % (alt, neu))
EOF
}
LISTE=${LISTE:-$S/tode-spieler.txt}
[ -s "$LISTE" ] || { echo "ABBRUCH: Spielerliste fehlt: $LISTE"; exit 0; }
B=$S/vor-tode-$(date +%m%d-%H%M%S)
namen=""
while read -r name uuid soll_alt soll_neu <&3; do
  [ -n "$name" ] || continue
  namen="$namen $name"; f=$M/world/players/stats/$uuid.json; alt=$soll_alt; neu=$soll_neu
  [ "$MODE" = zurueck ] && { alt=$soll_neu; neu=$soll_alt; }
  [ -f "$f" ] || { echo "$name: Statistikdatei fehlt"; continue; }
  # Nur bei eindeutigem "offline": online wuerde der Server die Datei beim Abmelden wieder ueberschreiben
  case "$(rc "execute if entity @a[name=$name]")" in
    "Test failed"*) ;;
    "Test passed"*) echo "$name: ist gerade online, uebersprungen (spaeter nochmal starten)"; continue;;
    *) echo "$name: RCON antwortet nicht, uebersprungen"; continue;;
  esac
  if [ "$DRY" = 1 ]; then echo "$name: $(setze "$f" $alt $neu probe)"; continue; fi
  mkdir -p $B && cp -p "$f" $B/ || { echo "$name: Sicherung fehlgeschlagen, uebersprungen"; continue; }
  echo "$name: $(setze "$f" $alt $neu)"
done 3< <(tr -d '\r' < "$LISTE")
for name in $namen; do echo "Tab-Zaehler: $(rc "scoreboard players get $name tode")"; done
if [ "$DRY" != 1 ]; then echo "Sicherung: $B"; echo "warte auf die Bestenliste ($WARTE s)"; sleep $WARTE; fi
[ -f "$BL" ] && $PY - "$BL" <<'EOF'
import json, sys
d = json.load(open(sys.argv[1], encoding='utf-8'))
def suche(o):
    if isinstance(o, dict):
        if o.get('id') == 'tode':
            print('Hub-Liste Tode: ' + (', '.join('%s %s' % (p['name'], p['wert']) for p in o['plaetze']) or 'leer'))
            return
        o = list(o.values())
    if isinstance(o, list):
        for v in o:
            suche(v)
suche(d)
EOF
echo "FERTIG"
exit 0
