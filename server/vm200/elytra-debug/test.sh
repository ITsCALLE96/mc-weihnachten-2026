#!/bin/bash
# Test mit nachgebautem Serverordner (kein echter Server)
set -u
H=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); mkdir -p "$T/plugins/Serverwahl" "$T/bin"
cp "$H/../../plugin-konfig/smp/plugins/Serverwahl/config.yml" "$T/plugins/Serverwahl/config.yml"
printf '#!/bin/sh\necho "serverwahl neu geladen"\n' > "$T/bin/python3"; chmod +x "$T/bin/python3"
C="$T/plugins/Serverwahl/config.yml"; cp "$C" "$T/orig"
lauf() { PATH="$T/bin:$PATH" SMP_DIR="$T" AUS="$1" bash "$H/einspielen.sh"; }
ok() { if eval "$2"; then echo "ok  $1"; else echo "NICHT OK  $1"; fi; }
a=$(lauf 0); ok "an meldet true" 'echo "$a" | grep -q "debug = true"'
ok "genau eine Zeile geaendert" '[ "$(diff "$T/orig" "$C" | grep -c "^>")" = 1 ]'
ok "Zeile ist debug true" 'diff "$T/orig" "$C" | grep -q "^>   debug: true"'
b=$(lauf 0); ok "zweiter Lauf aendert nichts" 'echo "$b" | grep -q "schon auf true"'
lauf 1 >/dev/null; ok "aus stellt Original her" 'cmp -s "$T/orig" "$C"'
rm -rf "$T"
