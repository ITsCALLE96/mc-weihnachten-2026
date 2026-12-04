#!/bin/bash
# Test der Wartungssperre gegen eine Kopie der Repo-Config. Aufruf: bash test.sh
D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); F=0
KONF="$D/../../plugin-konfig/smp/plugins/Serverwahl/config.yml"
ist() { if [ "$2" = "$3" ]; then echo "OK     $1"; else echo "FEHLER $1 -> '$2' (erwartet '$3')"; F=1; fi; }
mkdir -p $T/m/plugins/Serverwahl; C=$T/m/plugins/Serverwahl/config.yml
cat > $T/rcon.py <<'PY'
import sys, re, os
cfg = os.path.join(os.path.dirname(sys.argv[1]), "plugins", "Serverwahl", "config.yml")
cmd = sys.argv[2]
open(os.path.join(os.path.dirname(sys.argv[1]), "rcon.log"), "a").write(cmd + "\n")
if cmd == "serverwahl status":
    zu = "smp-wartung" in open(cfg, encoding="utf-8").read()
    print("SMP " + ("geschlossen" if zu else "offen"))
elif cmd == "list":
    print("There are 0 of a max of 20 players online:")
PY
PY=$(command -v python3 >/dev/null 2>&1 && python3 -c 1 2>/dev/null && echo python3 || echo "py -3")
lauf() { env SMP_DIR=$T/m RCON=$T/rcon.py PY="$PY" ZURUECK=${1:-0} bash "$D/einspielen.sh"; }
neu() { cp "$KONF" $C; rm -f $C.wartung-block $T/m/rcon.log; }
block() { awk '/^eroeffnung:/{a=1;print;next} a&&/^[^ ]/{a=0} a' $C | tr -d '\r'; }

neu; cp $C $T/orig; a=$(lauf); rc=$?
ist "an: Exit 0" "$rc" "0"
ist "an: Sperrdatei zeigt ins Leere" "$(block | grep -c 'datei: /AMP/geteilt/status/smp-wartung')" "1"
ist "an: Hinweistext" "$(block | grep -c 'Wartung, gleich wieder da!')" "1"
ist "an: keine Eroeffnungsbefehle" "$(block | grep -c 'befehle: \[\]') $(block | grep -c 'time set')" "1 0"
ist "an: Beitritt weiter gesperrt" "$(block | grep -c 'beitritt-sperren: true')" "1"
ist "an: Rest der Datei unveraendert" "$(diff <(sed '/^eroeffnung:/,/^[^ e]/d' $T/orig) <(sed '/^eroeffnung:/,/^[^ e]/d' $C) | grep -c '^[<>]')" "0"
ist "an: reload und Kontrolle" "$(grep -cE '^serverwahl (reload|status)$' $T/m/rcon.log)" "2"
a=$(lauf); a=$(lauf 1); ist "zweimal an, einmal zurueck: Datei wie vorher" "$(cmp -s $C $T/orig && echo gleich)" "gleich"
a=$(lauf 1); rc=$?; ist "zurueck ohne Wartung: nichts zu tun" "$rc $(cmp -s $C $T/orig && echo gleich)" "0 gleich"
neu; a=$(lauf); sed -i 's/^portale-sperren: true/portale-sperren: false/' $C; a=$(lauf 1)
ist "zurueck behaelt spaetere Aenderungen" "$(grep -c '^portale-sperren: false' $C) $(block | grep -c smp-offen) $(block | grep -c 'time set 0')" "1 1 1"
neu; sed -i '/^eroeffnung:/d' $C; cp $C $T/orig; a=$(lauf); rc=$?
ist "ohne Block: Abbruch, nichts geaendert" "$rc $(cmp -s $C $T/orig && echo gleich)" "1 gleich"
rm -rf $T; exit $F
