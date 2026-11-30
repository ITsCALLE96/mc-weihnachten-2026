#!/bin/bash
# Test fuer tode-korrigieren.sh gegen Kopien in einem Temp-Ordner (kein Server).
# Aufruf (Git Bash unter Windows): bash server/vm200/tode/test.sh server/vm200/tode/tode-korrigieren.sh
set -u
SKRIPT="$1"; T=$(mktemp -d); F=0
M=$T/mc; ST=$M/world/players/stats; mkdir -p $ST $T/staging
N=00000000-0000-4000-8000-000000000001; D=00000000-0000-4000-8000-000000000002
printf 'Spieler1 %s 2 1\nSpieler2 %s 1 0\n' $N $D > $T/spieler.txt
neu() { printf '{"stats":{"minecraft:custom":{"minecraft:deaths":%s,"minecraft:play_time":42},"minecraft:mined":{"minecraft:stone":7}},"DataVersion":4700}' "$1" > $ST/$2.json; }
cat > $T/rcon <<'EOF'
#!/bin/bash
case "$1" in
  *"@a[name="*) for p in ${ONLINE:-}; do case "$1" in *"name=$p]"*) echo "Test passed, count: 1"; exit 0;; esac; done; [ -n "${STUMM:-}" ] || echo "Test failed";;
  *) echo "x has 0 [Tode]";;
esac
EOF
chmod +x $T/rcon
lauf() { cat "$SKRIPT" | LISTE=$(cygpath -m $T/spieler.txt) M=$(cygpath -m $M) S=$(cygpath -m $T/staging) BL=$T/keine.json PY="py -3" RCON=$T/rcon WARTE=0 bash -s -- "$@" 2>&1; }
wert() { py -3 -c "import json,sys;print(json.load(open(sys.argv[1]))['stats']['minecraft:custom']['minecraft:deaths'])" $(cygpath -m $ST/$1.json) | tr -d '\r'; }
ist() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: erwartet $3, ist $2"; F=1; fi; }

neu 2 $N; neu 1 $D
vorher=$(cat $ST/$N.json)
DRY=1 lauf >/dev/null; ist "Probelauf aendert nichts" "$(wert $N) $(wert $D)" "2 1"
a=$(lauf); ist "beide um 1 gesenkt" "$(wert $N) $(wert $D)" "1 0"
ist "uebrige Werte gleich" "$(sed 's/"minecraft:deaths":1/"minecraft:deaths":2/' $ST/$N.json)" "$vorher"
ist "Sicherung vorhanden" "$(ls $T/staging/vor-tode-*/$N.json $T/staging/vor-tode-*/$D.json 2>/dev/null | wc -l)" "2"
ist "letzte Zeile FERTIG" "$(echo "$a" | tail -1)" "FERTIG"
lauf >/dev/null; ist "zweiter Lauf aendert nichts" "$(wert $N) $(wert $D)" "1 0"
lauf zurueck >/dev/null; ist "zurueck stellt wieder her" "$(wert $N) $(wert $D)" "2 1"
ONLINE=Spieler1 lauf >/dev/null; ist "Online-Spieler wird uebersprungen" "$(wert $N) $(wert $D)" "2 0"
neu 1 $D; STUMM=1 lauf >/dev/null; ist "ohne RCON-Antwort nichts" "$(wert $N) $(wert $D)" "2 1"
neu 3 $N; a=$(lauf); ist "unerwarteter Stand bleibt" "$(wert $N)" "3"
ist "unerwarteter Stand wird gemeldet" "$(echo "$a" | grep -c 'Spieler1.*FEHLER')" "1"
rm -rf $T; exit $F
