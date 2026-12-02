#!/bin/bash
# Test fuer wetter-pause.sh gegen eine Config-Kopie in einem Temp-Ordner (kein Server).
# Aufruf (Git Bash unter Windows): bash server/vm200/wetter/test.sh server/vm200/wetter/wetter-pause.sh
set -u
SKRIPT="$1"; T=$(mktemp -d); F=0
M=$T/mc; C=$M/plugins/Serverwahl/config.yml; mkdir -p $M/plugins/Serverwahl $T/staging $M/logs; : > $M/logs/latest.log
cat > $T/rcon <<'EOF'
#!/bin/bash
echo "${RCONANTWORT-serverwahl neu geladen (3 Kisten, 2 Portale)}"
EOF
chmod +x $T/rcon
neu() { cat > $C <<EOF
hub-server: hub
kalender:
  pause-min: 5
  pause-max: 7
wetter-rhythmus:
  aktiv: true
  welt: world
  pause-min: ${1:-40}
  pause-max: ${2:-60}
  dauer-min: 5
  dauer-max: 8
winter-generierung:
  pause-min: 1
  pause-max: 2
EOF
}
lauf() { M=$(cygpath -m $M) S=$(cygpath -m $T/staging) PY="py -3" RCON=$T/rcon bash "$SKRIPT" "$@" 2>&1; }
block() { sed -n '/^wetter-rhythmus:/,/^winter/p' $C | tr '\n' ' '; }
ist() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: erwartet [$3], ist [$2]"; F=1; fi; }
ASSERT_ALT=" wetter-rhythmus:   aktiv: true   welt: world   pause-min: 40   pause-max: 60   dauer-min: 5   dauer-max: 8 winter-generierung: "
ASSERT_NEU=" wetter-rhythmus:   aktiv: true   welt: world   pause-min: 90   pause-max: 150   dauer-min: 5   dauer-max: 8 winter-generierung: "
ASSERT_NEU=${ASSERT_NEU# }; ASSERT_ALT=${ASSERT_ALT# }

neu; a=$(DRY=1 lauf); ist "Probelauf aendert nichts" "$(block)" "${ASSERT_ALT}"
neu; a=$(lauf)
ist "pause 90-150, Dauer bleibt" "$(block)" "${ASSERT_NEU}"
ist "andere Bloecke unberuehrt" "$(grep -c 'pause-min: [157]$' $C)" "2"
ist "Sicherung vorhanden" "$(ls $T/staging/vor-wetter-*/config.yml 2>/dev/null | wc -l)" "1"
ist "Reload gemeldet" "$(echo "$a" | grep -c 'serverwahl neu geladen')" "1"
ist "letzte Zeile FERTIG" "$(echo "$a" | tail -1)" "FERTIG"
a=$(lauf); ist "zweiter Lauf: schon gesetzt" "$(echo "$a" | grep -c 'schon 90-150')" "1"
a=$(lauf zurueck); ist "zurueck stellt 40-60 her" "$(block)" "${ASSERT_ALT}"
neu 30 45; a=$(lauf); ist "unerwarteter Stand bleibt" "$(sed -n '/^wetter-rhythmus:/,/^winter/p' $C | grep -c 'pause-min: 30')" "1"
ist "unerwarteter Stand gemeldet" "$(echo "$a" | grep -c 'FEHLER')" "1"
neu; a=$(RCONANTWORT="" lauf); ist "ohne RCON-Antwort wird gewarnt" "$(echo "$a" | grep -c 'Reload nicht bestaetigt')" "1"
rm -rf $T; exit $F
