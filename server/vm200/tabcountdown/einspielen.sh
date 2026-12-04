#!/bin/bash
# Tab-Countdown vor Nether/End direkt unter dem Insel-Stand, fett, "Nether-Oeffnung in" (Pascal 04.12.), auf VM200 als root.
# Erster Stand (Tab statt Bossleiste) wurde am 04.12. 10:15 eingespielt; dieser Lauf ersetzt nur noch Text und Reihenfolge.
# Tauscht nur das Serverwahl-Jar in Hub und SMP und startet beide neu (Proxy bleibt an), nur wenn niemand online ist.
# Probelauf: DRY=1   Zurueck: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}
ALTSHA=247f7db0472d3f212b5dea2b8a64498893508461a6a9c9a33a3cb04ccf557ed5
NEUSHA=a36fbd3c43f156835ec1073ca55ac659114dd8607b7db7bf7b33840a18e80473
I=${I:-/home/amp/.ampdata/instances}; S=${S:-/root/mcw-staging}; WARTE=${WARTE:-5}
M=$I/MinecraftSMP01/Minecraft
NJ=$S/serverwahl-neu.jar
jar() { echo $I/Minecraft${1}01/Minecraft/plugins/serverwahl-1.0.0.jar; }
sha() { sha256sum "$1" 2>/dev/null | cut -d' ' -f1; }
setze() { cp "$1" "$2.neu" && chown --reference="$2" "$2.neu" && mv -f "$2.neu" "$2"; }
amp() { if [ -n "${AMPCMD:-}" ]; then $AMPCMD "$@"; else su - amp -c "ampinstmgr $*" </dev/null 2>&1 | tail -1; fi; }
offen() { if [ -n "${PORTCMD:-}" ]; then $PORTCMD $1; else (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null; fi; }
online() { if [ -n "${ONLINECMD:-}" ]; then $ONLINECMD; else ss -Htn state established '( sport = :25577 )' | grep -vc ' 127\.0\.0\.1:'; fi; }
rc() { if [ -n "${RCON:-}" ]; then $RCON "$1"; else python3 /usr/local/sbin/mc-rcon.py $M/server.properties "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g'; fi; }
hat() { [ "$(sha "$(jar Hub)")" = "$1" ] && [ "$(sha "$(jar SMP)")" = "$1" ]; }
n=$(online); echo "Verbindungen am Proxy: $n"
echo "vorher: Hub $(sha "$(jar Hub)" | cut -c1-12), SMP $(sha "$(jar SMP)" | cut -c1-12)"
if [ "$MODE" = zurueck ]; then
  B=$(ls -d $S/vor-tabtext-* 2>/dev/null | head -1)
  [ -n "$B" ] || { echo "ABBRUCH: keine Sicherung gefunden"; exit 0; }
  Q_Hub=$B/Hub.jar; Q_SMP=$B/SMP.jar
else
  if hat $NEUSHA; then echo "schon eingespielt, nichts zu tun"; echo "FERTIG"; exit 0; fi
  hat $ALTSHA || { echo "ABBRUCH: auf dem Server liegt ein anderes Jar als erwartet, nichts geaendert"; exit 0; }
  [ "$(sha $NJ)" = "$NEUSHA" ] || { echo "ABBRUCH: neues Jar fehlt oder falsche Pruefsumme"; [ "$DRY" = 1 ] || exit 0; }
  Q_Hub=$NJ; Q_SMP=$NJ
fi
if [ "$DRY" = 1 ]; then echo "wuerde: SMP und Hub stoppen, Jar tauschen, beide starten"; exit 0; fi
[ "$n" = 0 ] || { echo "ABBRUCH: es sind Spieler online, nichts geaendert"; exit 0; }
vorher=$(rc 'serverwahl mission status' | sed 's/, aktive Spieler jetzt [0-9]*//')
[ "$(online)" = 0 ] || { echo "ABBRUCH: inzwischen ist jemand online, nichts geaendert"; exit 0; }
echo "stop SMP: $(amp -q MinecraftSMP01)"
for i in $(seq 36); do offen 25568 || break; sleep $WARTE; done
if offen 25568; then echo "ABBRUCH: SMP laeuft noch, nichts geaendert"; exit 0; fi
echo "stop Hub: $(amp -q MinecraftHub01)"
for i in $(seq 36); do offen 25567 || break; sleep $WARTE; done
if offen 25567; then echo "ABBRUCH: Hub laeuft noch, nichts getauscht"; echo "start SMP: $(amp -s MinecraftSMP01)"; exit 0; fi
sleep $((WARTE * 3))
if [ "$MODE" != zurueck ]; then
  B=$S/vor-tabtext-$(date +%m%d-%H%M%S); mkdir -p $B
  for x in Hub SMP; do cp -p "$(jar $x)" $B/$x.jar; done
  echo "Sicherung: $B"
fi
setze $Q_Hub "$(jar Hub)" || echo "FEHLER: Jar Hub nicht getauscht"
setze $Q_SMP "$(jar SMP)" || echo "FEHLER: Jar SMP nicht getauscht"
echo "start Hub: $(amp -s MinecraftHub01)"
for i in $(seq 48); do offen 25567 && break; sleep $WARTE; done
if offen 25567; then echo "Port 25567 ok"; else echo "FEHLER Port 25567: Hub in AMP starten"; fi
echo "start SMP: $(amp -s MinecraftSMP01)"
for i in $(seq 48); do offen 25568 && break; sleep $WARTE; done
if offen 25568; then echo "Port 25568 ok"; else echo "FEHLER Port 25568: SMP in AMP starten"; fi
r=""; for i in $(seq 24); do r=$(rc tps) && [ -n "$r" ] && break; sleep $WARTE; done; echo "SMP ${r:-RCON antwortet nicht}"
echo "nachher: Hub $(sha "$(jar Hub)" | cut -c1-12), SMP $(sha "$(jar SMP)" | cut -c1-12)"
echo "Ladefehler Plugin: $(cat $I/Minecraft{Hub,SMP}01/Minecraft/logs/latest.log 2>/dev/null | grep -acE 'Error occurred while enabling Serverwahl|Could not load .*serverwahl')"
rc 'serverwahl termin liste'; echo
nachher=$(rc 'serverwahl mission status' | sed 's/, aktive Spieler jetzt [0-9]*//')
if [ "$vorher" = "$nachher" ]; then echo "ok   Spendenstand unveraendert"; else echo "ACHTUNG: Spendenstand anders als vorher"; fi
echo "FERTIG"
exit 0
