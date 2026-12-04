#!/bin/bash
# Neue Termine (Nether Sa 05.12. 18 Uhr, End Sa 12.12. 18 Uhr), 24-h-Countdown und Nether-Geraeusche (Pascal 04.12.), auf VM200 als root.
# Aendert in Hub und SMP: Plugin-Jar, zwei Zeitpunkte in der Serverwahl-Config, Resourcepack rp-v11 (Termine-Karte); im SMP eine
# Datapack-Funktion (Weihnachtswoche stuft die Phase nicht zurueck); Bedrock-Uebersetzung. Neustart Hub + SMP + Proxy (Pascal 04.12.: Bedrock-Texte), nur wenn niemand online ist.
# Probelauf: DRY=1   Zurueck: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}
JARSHA=5b8e40b87745d7e010ee26f0031ef7bfb8594e3f2d47ecab170aae3abb926298
FNSHA=20695bf9db974574c30ee2d9f03f001e65826309744011cf0edbae657ae1f641
GEYSHA=dbc2f78f077e021f1260ef8179d367fa731d851e3af13ec11f5ab0d86aa1fe34
RPSHA=65a48b4bae55b9a7be0c5a0e08cb733d55231a77
RPID=7eff49d6-52e0-41da-ba52-453c6e433743
RPURL=https://github.com/ITsCALLE96/mc-weihnachten-2026/releases/download/rp-v11/weihnachten-rp.zip
I=${I:-/home/amp/.ampdata/instances}; S=${S:-/root/mcw-staging}; WARTE=${WARTE:-5}
M=$I/MinecraftSMP01/Minecraft
NJ=$S/serverwahl-neu.jar; NF=$S/setzen_3-neu.mcfunction; NG=$S/geyser-neu.json
FN=$M/world/datapacks/leitfaden/data/leitfaden/function/phase/setzen_3.mcfunction
G=$I/MinecraftProxy01/Minecraft/plugins/Geyser-Velocity/locales/overrides/de_de.json
jar() { echo $I/Minecraft${1}01/Minecraft/plugins/serverwahl-1.0.0.jar; }
cfg() { echo $I/Minecraft${1}01/Minecraft/plugins/Serverwahl/config.yml; }
kvp() { echo $I/Minecraft${1}01/MinecraftModule.kvp; }
sha() { sha256sum "$1" 2>/dev/null | cut -d' ' -f1; }
setze() { cp "$1" "$2.neu" && chown --reference="$2" "$2.neu" && mv -f "$2.neu" "$2"; }
amp() { if [ -n "${AMPCMD:-}" ]; then $AMPCMD "$@"; else su - amp -c "ampinstmgr $*" </dev/null 2>&1 | tail -1; fi; }
offen() { if [ -n "${PORTCMD:-}" ]; then $PORTCMD $1; else (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null; fi; }
online() { if [ -n "${ONLINECMD:-}" ]; then $ONLINECMD; else ss -Htn state established '( sport = :25577 )' | grep -vc ' 127\.0\.0\.1:'; fi; }
rc() { if [ -n "${RCON:-}" ]; then $RCON "$1"; else python3 /usr/local/sbin/mc-rcon.py $M/server.properties "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g'; fi; }
# wie viele der zwei Zeitpunkte je Server alt bzw. neu sind
alt() { grep -cE 'zeitpunkt: "2026-12-(11|18)T18:00"' "$(cfg $1)"; }
neu() { grep -cE 'zeitpunkt: "2026-12-(05|12)T18:00"' "$(cfg $1)"; }
fertig() {
  local x; for x in Hub SMP; do [ "$(sha "$(jar $x)")" = "$JARSHA" ] && [ "$(neu $x)" = 2 ] && grep -q "$RPSHA" "$(kvp $x)" || return 1; done
  [ "$(sha $FN)" = "$FNSHA" ]
}
pack_pruefen() {
  local P v H=""; P=$(mktemp)
  for v in 1 2 3 4 5; do
    if [ -n "${PACKCMD:-}" ]; then $PACKCMD "$P"; else curl -sSfL --max-time 120 -o "$P" "$RPURL" </dev/null; fi && H=$(sha1sum "$P" | cut -d' ' -f1) && [ "$H" = "$RPSHA" ] && break
    echo "Download-Versuch $v ohne Erfolg"; sleep $((WARTE * 2))
  done
  rm -f "$P"; [ "$H" = "$RPSHA" ]
}
ab() { echo "ABBRUCH: $*"; [ "$DRY" = 1 ] || exit 0; }
n=$(online); echo "Verbindungen am Proxy: $n"
for x in Hub SMP; do [ -f "$(jar $x)" ] && [ -f "$(cfg $x)" ] && [ -f "$(kvp $x)" ] || { echo "ABBRUCH: Dateien in $x fehlen"; exit 0; }; done
if [ "$MODE" != zurueck ]; then
  if fertig; then echo "schon eingespielt, nichts zu tun"; echo "FERTIG"; exit 0; fi
  [ "$(sha $NJ)" = "$JARSHA" ] || ab "Plugin-Jar fehlt oder falsche Pruefsumme"
  [ "$(sha $NF)" = "$FNSHA" ] || ab "Datapack-Funktion fehlt oder falsche Pruefsumme"
  [ "$(sha $NG)" = "$GEYSHA" ] || ab "Bedrock-Uebersetzung fehlt oder falsche Pruefsumme"
  [ -f $FN ] || ab "Funktion setzen_3 im Server nicht gefunden"
  for x in Hub SMP; do
    [ $(($(alt $x) + $(neu $x))) = 2 ] || ab "Termine in $x anders als erwartet"
    [ "$(grep -cE '^Minecraft\.ResourcePack(URL|SHA1|ID)=' "$(kvp $x)")" = 3 ] || ab "AMP-Einstellungen in $x anders als erwartet"
  done
  pack_pruefen || ab "rp-v11 nicht abrufbar oder falsche Pruefsumme, nichts geaendert"
else
  L=$(ls -d $S/vor-termine-* 2>/dev/null | head -1); [ -n "$L" ] || { echo "ABBRUCH: keine Sicherung gefunden"; exit 0; }
fi
if [ "$DRY" = 1 ]; then
  echo "wuerde: SMP, Hub und Proxy stoppen; Jar, Termine, Pack, setzen_3, Bedrock-Texte; starten"
  for x in Hub SMP; do echo "$x: Jar $(sha "$(jar $x)" | cut -c1-12), Termine alt $(alt $x) neu $(neu $x), Pack $(grep -h '^Minecraft\.ResourcePackSHA1=' "$(kvp $x)" | cut -d= -f2 | cut -c1-12)"; done
  exit 0
fi
[ "$n" = 0 ] || { echo "ABBRUCH: es sind Spieler online, nichts geaendert"; exit 0; }
vorher=$(rc 'serverwahl mission status' | sed 's/, aktive Spieler jetzt [0-9]*//')
[ "$(online)" = 0 ] || { echo "ABBRUCH: inzwischen ist jemand online, nichts geaendert"; exit 0; }
echo "stop SMP: $(amp -q MinecraftSMP01)"
for i in $(seq 36); do offen 25568 || break; sleep $WARTE; done
if offen 25568; then echo "ABBRUCH: SMP laeuft noch, nichts geaendert"; exit 0; fi
echo "stop Hub: $(amp -q MinecraftHub01)"
for i in $(seq 36); do offen 25567 || break; sleep $WARTE; done
# Proxy zuletzt aus und zuerst wieder an (wie mc-neustart.sh); er liest die Bedrock-Uebersetzung nur beim Start
echo "stop Proxy: $(amp -q MinecraftProxy01)"
for i in $(seq 36); do offen 25577 || break; sleep $WARTE; done
sleep $((WARTE * 3))
if [ "$MODE" != zurueck ]; then
  B=$S/vor-termine-$(date +%m%d-%H%M%S); mkdir -p $B
  for x in Hub SMP; do
    cp -p "$(jar $x)" $B/$x.jar; cp -p "$(cfg $x)" $B/$x-config.yml; cp -p "$(kvp $x)" $B/$x.kvp
    setze $NJ "$(jar $x)" || echo "FEHLER: Jar $x nicht getauscht"
    sed -i 's/zeitpunkt: "2026-12-11T18:00"/zeitpunkt: "2026-12-05T18:00"/; s/zeitpunkt: "2026-12-18T18:00"/zeitpunkt: "2026-12-12T18:00"/' "$(cfg $x)"
    sed -i "s|^\(Minecraft\.ResourcePackURL=\)[^\r]*|\1$RPURL|; s|^\(Minecraft\.ResourcePackSHA1=\)[^\r]*|\1$RPSHA|; s|^\(Minecraft\.ResourcePackID=\)[^\r]*|\1$RPID|" "$(kvp $x)"
  done
  cp -p $FN $B/setzen_3.mcfunction; setze $NF $FN || echo "FEHLER: setzen_3 nicht getauscht"
  if [ -f $G ]; then cp -p $G $B/bedrock-de_de.json; cp $NG $G; fi
  echo "Sicherung: $B"
else
  for x in Hub SMP; do setze $L/$x.jar "$(jar $x)" || echo "FEHLER: Jar $x nicht zurueck"; cp -p $L/$x-config.yml "$(cfg $x)"; cp -p $L/$x.kvp "$(kvp $x)"; done
  cp -p $L/setzen_3.mcfunction $FN
  [ -f $L/bedrock-de_de.json ] && cp -p $L/bedrock-de_de.json $G
  echo "zurueck auf $L"
fi
echo "start Proxy: $(amp -s MinecraftProxy01)"
for i in $(seq 48); do offen 25577 && break; sleep $WARTE; done
if offen 25577; then echo "Port 25577 ok (Proxy)"; else echo "FEHLER Port 25577: Proxy in AMP starten"; fi
echo "start Hub: $(amp -s MinecraftHub01)"
for i in $(seq 48); do offen 25567 && break; sleep $WARTE; done
if offen 25567; then echo "Port 25567 ok"; else echo "FEHLER Port 25567"; fi
echo "start SMP: $(amp -s MinecraftSMP01)"
for i in $(seq 48); do offen 25568 && break; sleep $WARTE; done
if offen 25568; then echo "Port 25568 ok"; else echo "FEHLER Port 25568"; fi
r=""; for i in $(seq 24); do r=$(rc tps) && [ -n "$r" ] && break; sleep $WARTE; done; echo "SMP ${r:-RCON antwortet nicht}"
echo "Ladefehler Plugin: $(grep -acE 'Error occurred while enabling Serverwahl|Could not load .*serverwahl' $M/logs/latest.log)"
for x in Hub SMP; do echo "$x: Jar $(sha "$(jar $x)" | cut -c1-12), Pack $(grep -h '^resource-pack-sha1=' $I/Minecraft${x}01/Minecraft/server.properties 2>/dev/null | cut -d= -f2 | cut -c1-12)"; grep -a 'Termine (' $I/Minecraft${x}01/Minecraft/logs/latest.log 2>/dev/null | tail -1 | sed 's/.*\(Termine (\)/\1/'; done
rc 'serverwahl termin liste'; echo
bedrock() { if [ -n "${UDPCMD:-}" ]; then $UDPCMD; else ss -Hlun '( sport = :19132 )' | grep -q .; fi; }
for i in $(seq 24); do bedrock && break; sleep $WARTE; done
if bedrock; then echo "Bedrock-Port 19132 ok"; else echo "FEHLER: Bedrock-Port 19132 lauscht nicht"; fi
nachher=$(rc 'serverwahl mission status' | sed 's/, aktive Spieler jetzt [0-9]*//')
if [ "$vorher" = "$nachher" ]; then echo "ok   Spendenstand unveraendert"; else echo "ACHTUNG: Spendenstand anders als vorher"; fi
echo "FERTIG"
exit 0
