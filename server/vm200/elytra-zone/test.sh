#!/bin/bash
# Test mit nachgebautem Serverordner (kein echter Server). Vorlage: Repo-Config mit den alten Radien
set -u
H=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); mkdir -p "$T/plugins/Serverwahl" "$T/bin"
C="$T/plugins/Serverwahl/config.yml"
sed -E '/^spawn-elytra:/,/^wetter-rhythmus:/ { s/^(    - \{mitte: .*radius: )[0-9]+,/\126,/; s/^(  radius: )[0-9]+/\128/; }' "$H/../../plugin-konfig/smp/plugins/Serverwahl/config.yml" > "$C"; cp "$C" "$T/orig"
printf '#!/bin/sh\necho "serverwahl neu geladen"\n' > "$T/bin/python3"; chmod +x "$T/bin/python3"
lauf() { PATH="$T/bin:$PATH" SMP_DIR="$T" ZURUECK="$1" OHNE_DEBUG="$2" bash "$H/einspielen.sh"; }
ok() { if eval "$2"; then echo "ok  $1"; else echo "NICHT OK  $1"; fi; }
a=$(lauf 0 0); ok "meldet 32/32 mit debug" 'echo "$a" | grep -q "OK: debug true insel 32 spawn 32"'
ok "genau drei Zeilen geaendert" '[ "$(diff "$T/orig" "$C" | grep -c "^>")" = 3 ]'
ok "Bruecke und Mitten unveraendert" '! diff "$T/orig" "$C" | grep -qE "von:|mitte: \"-1 47\""'
b=$(lauf 0 0); ok "zweiter Lauf geht" 'echo "$b" | grep -q "OK: debug true insel 32 spawn 32"'
lauf 1 0 >/dev/null; ok "zurueck stellt Original her" 'cmp -s "$T/orig" "$C"'
c=$(lauf 0 1); ok "ohne debug nur Radius" 'echo "$c" | grep -q "OK: debug false insel 32 spawn 32" && [ "$(diff "$T/orig" "$C" | grep -c "^>")" = 2 ]'
echo "x: 1" > "$C"; d=$(lauf 0 0); ok "fremde Datei wird nicht angefasst" 'echo "$d" | grep -q FEHLER && [ "$(cat "$C")" = "x: 1" ]'
rm -rf "$T"
