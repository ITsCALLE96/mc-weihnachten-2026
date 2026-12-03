#!/bin/bash
# SMP-Schwierigkeit von Easy auf Normal (Pascal 03.12.: "okay lass uns das umstellen bitte"). Auf VM200 als root.
# Ursache: Die Welt wurde lokal mit difficulty=easy erzeugt; Paper 26.3 liest server.properties bei bestehender Welt nicht.
# Per RCON je Dimension setzen und speichern, kein Neustart; der Wert steht dann in den Weltdaten und bleibt nach Neustarts.
# Probelauf: DRY=1   Zurueck auf Easy: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}; WARTE=${WARTE:-5}
M=${M:-/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft}
rc() { ${RCON:-python3 /usr/local/sbin/mc-rcon.py $M/server.properties} "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g' | head -1; }
if [ "$MODE" = zurueck ]; then ALT=Normal; NEU=Easy; else ALT=Easy; NEU=Normal; fi
neuklein=$(echo $NEU | tr A-Z a-z)
for d in overworld the_nether the_end; do
  q="execute in minecraft:$d run difficulty"
  ist=$(rc "$q")
  case "$ist" in
    "") echo "ABBRUCH: RCON antwortet nicht, nichts weiter geaendert"; exit 0;;
    *" $NEU") echo "$d: schon $NEU";;
    *" $ALT")
      if [ "$DRY" = 1 ]; then echo "$d: wuerde $ALT -> $NEU"
      else echo "$d: $ALT -> $(rc "$q $neuklein")"; fi;;
    *) echo "$d: FEHLER, unerwartete Antwort '$ist', nicht geaendert";;
  esac
done
if [ "$DRY" = 1 ]; then echo "Probelauf, nichts geaendert"; echo "FERTIG"; exit 0; fi
echo "Speichern: $(rc "save-all flush")"
sleep $WARTE
for d in overworld the_nether the_end; do echo "nachher $d: $(rc "execute in minecraft:$d run difficulty")"; done
[ -d "$M/world" ] && python3 - "$M" <<'EOF'
import glob, gzip, re, sys
for f in sorted(glob.glob(sys.argv[1] + '/world/dimensions/minecraft/*/data/paper/level_overrides.dat')):
    m = re.search(rb'\x00\x0adifficulty\x00.([a-z]+)', gzip.open(f).read())
    print('gespeichert', f.split('/')[-4], m.group(1).decode() if m else '?')
EOF
echo "FERTIG"
exit 0
