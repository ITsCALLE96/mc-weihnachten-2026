#!/bin/bash
# Test fuer schwierigkeit.sh mit Fake-RCON (kein Server).
# Aufruf (Git Bash unter Windows): bash server/vm200/schwierigkeit/test.sh server/vm200/schwierigkeit/schwierigkeit.sh
set -u
SKRIPT="$1"; T=$(mktemp -d); F=0
cat > $T/rcon <<'EOF'
#!/bin/bash
# Fake-RCON: je Dimension eine Datei in $ZUSTAND; protokolliert jeden Befehl
echo "$1" >> $ZUSTAND/befehle
[ -n "${STUMM:-}" ] && exit 0
gross() { echo "$(tr a-z A-Z <<<"${1:0:1}")${1:1}"; }
case "$1" in
  "execute in minecraft:"*" run difficulty") d=${1#execute in minecraft:}; d=${d%% *}; echo "The difficulty is $(gross $(cat $ZUSTAND/$d))";;
  "execute in minecraft:"*" run difficulty "*) d=${1#execute in minecraft:}; d=${d%% *}; w=${1##* }; echo $w > $ZUSTAND/$d; echo "The difficulty has been set to $(gross $w)";;
  "save-all flush") echo "Saved the game";;
  *) echo "?";;
esac
EOF
chmod +x $T/rcon
neu() { for d in overworld the_nether the_end; do echo ${1:-easy} > $T/$d; done; : > $T/befehle; }
lauf() { ZUSTAND=$T RCON=$T/rcon M=$T/keinserver WARTE=0 bash "$SKRIPT" "$@" 2>&1; }
stand() { echo "$(cat $T/overworld) $(cat $T/the_nether) $(cat $T/the_end)"; }
ist() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: erwartet [$3], ist [$2]"; F=1; fi; }

neu; a=$(DRY=1 lauf); ist "Probelauf aendert nichts" "$(stand)" "easy easy easy"
ist "Probelauf speichert nicht" "$(grep -c save-all $T/befehle)" "0"
neu; a=$(lauf); ist "alle drei auf normal" "$(stand)" "normal normal normal"
ist "danach gespeichert" "$(grep -c 'save-all flush' $T/befehle)" "1"
ist "meldet Nachher Normal 3x" "$(echo "$a" | grep -c '^nachher .*Normal')" "3"
ist "letzte Zeile FERTIG" "$(echo "$a" | tail -1)" "FERTIG"
: > $T/befehle; a=$(lauf); ist "zweiter Lauf setzt nichts" "$(grep -c 'run difficulty normal' $T/befehle)" "0"
a=$(lauf zurueck); ist "zurueck auf easy" "$(stand)" "easy easy easy"
neu; echo hard > $T/the_end; a=$(lauf); ist "unerwarteter Stand bleibt" "$(stand)" "normal normal hard"
ist "unerwarteter Stand gemeldet" "$(echo "$a" | grep -c 'the_end: FEHLER')" "1"
neu; a=$(STUMM=1 lauf); ist "ohne RCON nichts" "$(stand)" "easy easy easy"
ist "ohne RCON Abbruch gemeldet" "$(echo "$a" | grep -c 'ABBRUCH')" "1"
rm -rf $T; exit $F
