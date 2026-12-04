#!/bin/bash
# Schlafen: players_sleeping_percentage im SMP von 25 auf 33 (Pascal 04.12.; 02.12. war es von 50 auf 25 gesenkt). Auf VM200 als root.
# Setzt den Wert sofort per RCON und dauerhaft in plugins/Serverwahl/config.yml (Block spielregeln), laedt serverwahl neu, kein Neustart.
# Probelauf: DRY=1   Zurueck auf 25: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}; PY=${PY:-python3}
M=${M:-/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft}
S=${S:-/root/mcw-staging}
C=$M/plugins/Serverwahl/config.yml
rc() { ${RCON:-python3 /usr/local/sbin/mc-rcon.py $M/server.properties} "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g'; }
if [ "$MODE" = zurueck ]; then ALT=33; NEU=25; else ALT=25; NEU=33; fi
[ -f "$C" ] || { echo "ABBRUCH: $C fehlt"; exit 0; }
B=$S/vor-schlafen-$(date +%m%d-%H%M%S)
if [ "$DRY" != 1 ]; then mkdir -p $B && cp -p "$C" $B/config.yml || { echo "ABBRUCH: Sicherung fehlgeschlagen"; exit 0; }; fi
res=$($PY - "$C" $ALT $NEU "$DRY" <<'EOF'
import re, sys
datei, alt, neu, dry = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
zeilen = open(datei, encoding='utf-8').read().split('\n')
try:
    start = zeilen.index('spielregeln:')
except ValueError:
    print('FEHLER: Block spielregeln fehlt, nichts geaendert'); sys.exit(0)
ende = start + 1
while ende < len(zeilen) and (zeilen[ende].startswith(' ') or zeilen[ende] == ''):
    ende += 1
treffer = [i for i in range(start + 1, ende) if re.match(r'^  players_sleeping_percentage: \d+\s*$', zeilen[i])]
if len(treffer) != 1:
    print('FEHLER: players_sleeping_percentage nicht eindeutig gefunden, nichts geaendert'); sys.exit(0)
ist = int(zeilen[treffer[0]].split(':')[1])
if ist == neu:
    print('schon %d, nichts zu tun' % neu); sys.exit(0)
if ist != alt:
    print('FEHLER: Stand ist %d statt %d, nichts geaendert' % (ist, alt)); sys.exit(0)
if dry == '1':
    print('wuerde %d -> %d' % (alt, neu)); sys.exit(0)
zeilen[treffer[0]] = '  players_sleeping_percentage: %d' % neu
open(datei, 'w', encoding='utf-8', newline='').write('\n'.join(zeilen))
print('%d -> %d' % (alt, neu))
EOF
)
echo "Config: $res"
case "$res" in FEHLER*) exit 0;; esac
echo "Gamerule jetzt: $(rc "execute in minecraft:overworld run gamerule players_sleeping_percentage" | head -1)"
if [ "$DRY" = 1 ]; then echo "Probelauf, nichts geaendert"; echo "FERTIG"; exit 0; fi
case "$res" in schon*) echo "Config war schon so; Gamerule wird trotzdem gesetzt";; esac
echo "Setzen: $(rc "execute in minecraft:overworld run gamerule players_sleeping_percentage $NEU" | head -1)"
r=$(rc "serverwahl reload")
case "$r" in *"neu geladen"*) echo "Reload: $r";; *) echo "Reload nicht bestaetigt (Antwort: ${r:-keine}), Config gilt spaetestens nach dem naechsten Start";; esac
sleep 2
echo "Gamerule jetzt: $(rc "execute in minecraft:overworld run gamerule players_sleeping_percentage" | head -1)"
echo "Serverwahl-Fehler im aktuellen Log: $(grep -ac 'Serverwahl.*\(ERROR\|Exception\)' $M/logs/latest.log)"
echo "Sicherung: $B"
echo "FERTIG"
exit 0
