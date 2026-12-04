#!/bin/bash
# Wartungssperre SMP ohne Neustart: nur der Block "eroeffnung" der Serverwahl-Config wird getauscht, dann /serverwahl reload.
# Nur Admins (serverwahl.vorab = op) kommen drauf. Bleibt ueber Neustarts bestehen. Aufheben: ZURUECK=1.
# befehle: [] ist Absicht, sonst liefen beim Aufheben die Eroeffnungsbefehle erneut (time set 0, weather clear).
set -u
I=${SMP_DIR:-/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft}
RCON=${RCON:-/usr/local/sbin/mc-rcon.py}
PY=${PY:-python3}
C="$I/plugins/Serverwahl/config.yml"
ORIG="$C.wartung-block"
block() { awk '/^eroeffnung:/{a=1;print;next} a&&/^[^ ]/{a=0} a' "$1"; }
rcon() { $PY "$RCON" "$I/server.properties" "$1" </dev/null; }
tausche() { # $1 = Datei mit neuem Block
  N=$(mktemp)
  awk -v neu="$1" '/^eroeffnung:/{a=1; while ((getline z < neu) > 0) print z; next} a&&/^[^ ]/{a=0} !a' "$C" > "$N" && cat "$N" > "$C"
  rm -f "$N"
}
[ -f "$C" ] || { echo "FEHLER: $C fehlt"; exit 1; }
[ -n "$(block "$C")" ] || { echo "FEHLER: Block eroeffnung nicht gefunden, nichts geaendert"; exit 1; }
if block "$C" | grep -q 'smp-wartung'; then AN=1; else AN=0; fi

if [ "${ZURUECK:-0}" = 1 ]; then
  if [ $AN = 0 ]; then echo "OK: Wartung ist nicht an, nichts zu tun"; exit 0; fi
  [ -s "$ORIG" ] || { echo "FEHLER: gespeicherter Block $ORIG fehlt, nichts geaendert"; exit 1; }
  tausche "$ORIG"; SOLL=offen
else
  if [ $AN = 0 ]; then
    block "$C" | grep -q 'datei: ' || { echo "FEHLER: Block eroeffnung unerwartet, nichts geaendert"; exit 1; }
    block "$C" > "$ORIG"
    NEU=$(mktemp)
    printf 'eroeffnung:\n  # WARTUNG: aufheben mit server/vm200/wartung/run.ps1 -Zurueck\n  datei: /AMP/geteilt/status/smp-wartung\n  beitritt-sperren: true\n  text: "<yellow>Wartung, gleich wieder da!"\n  befehle: []\n' > "$NEU"
    tausche "$NEU"; rm -f "$NEU"
  fi
  SOLL=geschlossen
fi

rcon "serverwahl reload" || { echo "FEHLER: reload ging nicht (Datei ist geaendert, wirkt spaetestens beim Neustart)"; exit 1; }
STAND=$(rcon "serverwahl status")
echo "$STAND"
case "$STAND" in
  *"SMP $SOLL"*) ;;
  *) echo "FEHLER: Server meldet nicht '$SOLL', bitte pruefen"; exit 1 ;;
esac
rcon "list"
echo
if [ "$SOLL" = geschlossen ]; then
  echo "OK: WARTUNG AN. Nur Admins kommen auf den SMP. Wer schon drauf ist, bleibt drauf."
else
  echo "OK: Wartung aufgehoben, der SMP ist wieder offen."
fi
exit 0
