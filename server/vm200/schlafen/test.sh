#!/bin/bash
# Test fuer schlafen-prozent.sh gegen eine Config-Kopie in einem Temp-Ordner (kein Server).
# Aufruf (Git Bash unter Windows): bash server/vm200/schlafen/test.sh server/vm200/schlafen/schlafen-prozent.sh
set -u
SKRIPT="$1"; T=$(mktemp -d); F=0
M=$T/mc; C=$M/plugins/Serverwahl/config.yml; mkdir -p $M/plugins/Serverwahl $T/staging $M/logs; : > $M/logs/latest.log
echo 50 > $T/gr
cat > $T/rcon <<'EOF'
#!/bin/bash
# Fake-RCON: merkt sich die Gamerule in $GRDATEI, zaehlt Reloads in $GRDATEI.reloads
case "$1" in
  "serverwahl reload") echo x >> $GRDATEI.reloads; echo "serverwahl neu geladen (1 Kisten, 0 Portale)";;
  *"gamerule players_sleeping_percentage "[0-9]*) echo "${1##* }" > $GRDATEI; echo "Game rule players_sleeping_percentage has been updated to ${1##* }";;
  *"gamerule players_sleeping_percentage") echo "Game rule players_sleeping_percentage is currently set to $(cat $GRDATEI)";;
  *) echo "?";;
esac
EOF
chmod +x $T/rcon
neu() { cat > $C <<EOF
hub-server: hub
spielregeln:
  max_snow_accumulation_height: 2
  # Kommentar
  players_sleeping_percentage: ${1:-50}
neujahr:
  aktiv: true
other:
  players_sleeping_percentage: 99
EOF
}
lauf() { M=$(cygpath -m $M) S=$(cygpath -m $T/staging) PY="py -3" RCON=$T/rcon GRDATEI=$(cygpath -m $T/gr) bash "$SKRIPT" "$@" 2>&1; }
wert() { sed -n '/^spielregeln:/,/^neujahr/p' $C | grep -E '^  players_sleeping_percentage' | tr -d ' \r'; }
ist() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: erwartet [$3], ist [$2]"; F=1; fi; }
export GRDATEI=$(cygpath -m $T/gr)

neu; echo 50 > $T/gr; a=$(DRY=1 lauf); ist "Probelauf: Config unveraendert" "$(wert)" "players_sleeping_percentage:50"
ist "Probelauf: Gamerule unveraendert" "$(cat $T/gr)" "50"
neu; echo 50 > $T/gr; a=$(lauf)
ist "Config 25" "$(wert)" "players_sleeping_percentage:25"
ist "Gamerule 25 gesetzt" "$(cat $T/gr)" "25"
ist "anderer Block unberuehrt" "$(grep -c '^  players_sleeping_percentage: 99' $C)" "1"
ist "Rest der Datei gleich" "$(grep -c -E 'max_snow_accumulation_height: 2|aktiv: true|# Kommentar' $C)" "3"
ist "Sicherung vorhanden" "$(ls $T/staging/vor-schlafen-*/config.yml 2>/dev/null | wc -l)" "1"
ist "Reload ausgefuehrt" "$(wc -l < $T/gr.reloads | tr -d ' ')" "1"
ist "Bestaetigung 25" "$(echo "$a" | grep -c 'Gamerule jetzt: .*currently set to 25')" "1"
ist "letzte Zeile FERTIG" "$(echo "$a" | tail -1)" "FERTIG"
a=$(lauf); ist "zweiter Lauf: schon gesetzt" "$(echo "$a" | grep -c 'schon 25')" "1"
a=$(lauf zurueck); ist "zurueck: Config 50" "$(wert)" "players_sleeping_percentage:50"
ist "zurueck: Gamerule 50" "$(cat $T/gr)" "50"
neu 30; a=$(lauf); ist "unerwarteter Stand bleibt" "$(wert)" "players_sleeping_percentage:30"
ist "unerwarteter Stand gemeldet" "$(echo "$a" | grep -c 'FEHLER')" "1"
ist "unerwarteter Stand: Gamerule nicht angefasst" "$(cat $T/gr)" "50"
rm -rf $T; exit $F
