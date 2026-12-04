#!/bin/bash
# Spawn-Elytra (SMP): Radius beider Zonen auf 32 (Pascal 04.12.) und Debug-Log an. Kein Neustart: /serverwahl reload.
# ZURUECK=1: Radius 26/28, Debug aus. OHNE_DEBUG=1: nur Radius.
set -u
I=${SMP_DIR:-/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft}
RCON=${RCON:-/usr/local/sbin/mc-rcon.py}
C="$I/plugins/Serverwahl/config.yml"
block() { sed -n '/^spawn-elytra:/,/^wetter-rhythmus:/p' "$C" | tr -d '\r'; }
werte() { block | sed -nE 's/^    - \{mitte: .*radius: ([0-9]+),.*/insel \1/p; s/^  radius: ([0-9]+).*/spawn \1/p; s/^  debug: ([a-z]+).*/debug \1/p' | sort | tr '\n' ' '; }
[ -f "$C" ] || { echo "FEHLER: $C fehlt"; exit 1; }
if [ "${ZURUECK:-0}" = 1 ]; then RI=26; RS=28; D=false; else RI=32; RS=32; D=true; [ "${OHNE_DEBUG:-0}" = 1 ] && D=false; fi
vorher=$(werte)
case "$vorher" in
  "debug "*" insel "*" spawn "*" ") ;;
  *) echo "FEHLER: Zonen nicht wie erwartet gefunden ($vorher), nichts geaendert"; exit 1 ;;
esac
SOLL="debug $D insel $RI spawn $RS "
echo "vorher:  $vorher"
if [ "$vorher" != "$SOLL" ]; then
  cp -p "$C" "$C.vor-elytra-zone"
  sed -i -E "/^spawn-elytra:/,/^wetter-rhythmus:/ { s/^(    - \{mitte: .*radius: )[0-9]+,/\1$RI,/; s/^(  radius: )[0-9]+/\1$RS/; s/^(  debug: )[a-z]+/\1$D/; }" "$C"
  if [ "$(werte)" != "$SOLL" ]; then cp -p "$C.vor-elytra-zone" "$C"; echo "FEHLER: Aenderung fehlgeschlagen, alte Datei zurueck"; exit 1; fi
fi
python3 "$RCON" "$I/server.properties" "serverwahl reload" </dev/null || { echo "FEHLER: reload ging nicht (Datei ist geaendert, wirkt spaetestens beim Neustart)"; exit 1; }
echo
echo "OK: $(werte)"
exit 0
