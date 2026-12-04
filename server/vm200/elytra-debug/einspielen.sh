#!/bin/bash
# Schaltet das Debug-Log der Spawn-Elytra auf dem SMP an (AUS=1: wieder aus). Kein Neustart: /serverwahl reload.
set -u
I=${SMP_DIR:-/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft}
RCON=${RCON:-/usr/local/sbin/mc-rcon.py}
C="$I/plugins/Serverwahl/config.yml"
if [ "${AUS:-0}" = 1 ]; then ALT=true; NEU=false; else ALT=false; NEU=true; fi
stand() { sed -n '/^spawn-elytra:/,/^[a-z][a-z-]*:/p' "$C" | grep -E '^  debug:' | tr -d '\r'; }
[ -f "$C" ] || { echo "FEHLER: $C fehlt"; exit 1; }
[ -n "$(stand)" ] || { echo "FEHLER: spawn-elytra debug nicht gefunden, nichts geaendert"; exit 1; }
if [ "$(stand)" = "  debug: $NEU" ]; then echo "Steht schon auf $NEU."; else
  cp -p "$C" "$C.vor-elytra-debug"
  sed -i "/^spawn-elytra:/,/^wetter-rhythmus:/ s/^  debug: $ALT/  debug: $NEU/" "$C"
  [ "$(stand)" = "  debug: $NEU" ] || { cp -p "$C.vor-elytra-debug" "$C"; echo "FEHLER: Aenderung fehlgeschlagen, alte Datei zurueck"; exit 1; }
fi
python3 "$RCON" "$I/server.properties" "serverwahl reload" </dev/null
echo
echo "OK: spawn-elytra debug = $NEU"
exit 0
