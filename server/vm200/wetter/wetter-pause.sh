#!/bin/bash
# Wetterpause im SMP von 40-60 auf 90-150 Minuten (Spielerwunsch weniger Regen, Pascal 02.12.). Auf VM200 als root.
# Aendert nur pause-min/pause-max im Block wetter-rhythmus, laedt serverwahl per RCON neu, kein Neustart.
# Probelauf: DRY=1   Zurueck auf 40-60: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}; PY=${PY:-python3}
M=${M:-/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft}
S=${S:-/root/mcw-staging}
C=$M/plugins/Serverwahl/config.yml
rc() { ${RCON:-python3 /usr/local/sbin/mc-rcon.py $M/server.properties} "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g'; }
if [ "$MODE" = zurueck ]; then AMIN=90; AMAX=150; NMIN=40; NMAX=60; else AMIN=40; AMAX=60; NMIN=90; NMAX=150; fi
[ -f "$C" ] || { echo "ABBRUCH: $C fehlt"; exit 0; }
B=$S/vor-wetter-$(date +%m%d-%H%M%S)
if [ "$DRY" != 1 ]; then mkdir -p $B && cp -p "$C" $B/config.yml || { echo "ABBRUCH: Sicherung fehlgeschlagen"; exit 0; }; fi
$PY - "$C" $AMIN $AMAX $NMIN $NMAX "$DRY" <<'EOF'
import re, sys
datei, amin, amax, nmin, nmax, dry = sys.argv[1], *map(int, sys.argv[2:6]), sys.argv[6]
zeilen = open(datei, encoding='utf-8').read().split('\n')
try:
    start = zeilen.index('wetter-rhythmus:')
except ValueError:
    print('FEHLER: Block wetter-rhythmus fehlt, nichts geaendert'); sys.exit(0)
ende = start + 1
while ende < len(zeilen) and (zeilen[ende].startswith(' ') or zeilen[ende] == ''):
    ende += 1
idx = {}
for i in range(start + 1, ende):
    m = re.match(r'^  (pause-min|pause-max): (\d+)\s*$', zeilen[i])
    if m: idx[m.group(1)] = (i, int(m.group(2)))
if set(idx) != {'pause-min', 'pause-max'}:
    print('FEHLER: pause-min/pause-max nicht eindeutig gefunden, nichts geaendert'); sys.exit(0)
ist = (idx['pause-min'][1], idx['pause-max'][1])
if ist == (nmin, nmax):
    print('schon %d-%d, nichts zu tun' % (nmin, nmax)); sys.exit(0)
if ist != (amin, amax):
    print('FEHLER: Stand ist %d-%d statt %d-%d, nichts geaendert' % (ist + (amin, amax))); sys.exit(0)
if dry == '1':
    print('wuerde %d-%d -> %d-%d' % (amin, amax, nmin, nmax)); sys.exit(0)
zeilen[idx['pause-min'][0]] = '  pause-min: %d' % nmin
zeilen[idx['pause-max'][0]] = '  pause-max: %d' % nmax
open(datei, 'w', encoding='utf-8', newline='').write('\n'.join(zeilen))
print('%d-%d -> %d-%d' % (amin, amax, nmin, nmax))
EOF
if [ "$DRY" = 1 ]; then echo "Probelauf, nichts geaendert"; echo "FERTIG"; exit 0; fi
echo "Block jetzt:"; sed -n '/^wetter-rhythmus:/,/dauer-max/p' $C
r=$(rc "serverwahl reload")
case "$r" in *"neu geladen"*) echo "Reload: $r";; *) echo "Reload nicht bestaetigt (Antwort: ${r:-keine}), Werte gelten erst nach naechstem Reload";; esac
echo "Serverwahl-Fehler im aktuellen Log:$(grep -ac 'Serverwahl.*\(ERROR\|Exception\)' $M/logs/latest.log)"
echo "Sicherung: $B"
echo "Hinweis: Die laufende klare Phase endet noch nach der alten Pause (hoechstens 60 min), danach gilt 90-150."
echo "FERTIG"
exit 0
