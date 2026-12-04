#!/bin/bash
# Update-Paket (Pascal 04.12.), auf VM200 als root. Ersetzt das nie gelaufene "Moderatoren"-Skript.
# 1) "Moderatoren" aus den Spielertexten: Resourcepack rp-v12 (Hub+SMP), eine Zeile der Tab-Liste, Ratsherrin im Hub,
#    Bedrock-Uebersetzung (wirkt erst beim naechsten Proxy-Neustart)
# 2) einmaliger Update-Hinweis beim Beitritt: neues Serverwahl-Jar (Hub+SMP), Block update-hinweis nur in der SMP-Config
# 3) DiscordSRV: Einladungs-Platzhalter durch den echten Link ersetzen (Hub+SMP)
# Neustart nur Hub + SMP, nur wenn niemand online ist.  Probelauf: DRY=1   Zurueck: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}
ALTRPSHA=65a48b4bae55b9a7be0c5a0e08cb733d55231a77
RPSHA=5506159591097dbcd9fda24d18e903ff521936df
RPID=aee6f26d-b037-4022-9ffd-aba41a3b95ca
RPURL=https://github.com/ITsCALLE96/mc-weihnachten-2026/releases/download/rp-v12/weihnachten-rp.zip
I=${I:-/home/amp/.ampdata/instances}; S=${S:-/root/mcw-staging}; WARTE=${WARTE:-5}
M=$I/MinecraftSMP01/Minecraft
F=$I/MinecraftHub01/Minecraft/world/datapacks/hub/data/hub/function/stand/1.mcfunction
G=$I/MinecraftProxy01/Minecraft/plugins/Geyser-Velocity/locales/overrides/de_de.json
cfg() { echo $I/Minecraft${1}01/Minecraft/plugins/Serverwahl/config.yml; }
kvp() { echo $I/Minecraft${1}01/MinecraftModule.kvp; }
amp() { if [ -n "${AMPCMD:-}" ]; then $AMPCMD "$@"; else su - amp -c "ampinstmgr $*" </dev/null 2>&1 | tail -1; fi; }
offen() { if [ -n "${PORTCMD:-}" ]; then $PORTCMD $1; else (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null; fi; }
online() { if [ -n "${ONLINECMD:-}" ]; then $ONLINECMD; else ss -Htn state established '( sport = :25577 )' | grep -vc ' 127\.0\.0\.1:'; fi; }
rc() { if [ -n "${RCON:-}" ]; then $RCON "$1"; else python3 /usr/local/sbin/mc-rcon.py $M/server.properties "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g'; fi; }
pack_pruefen() {
  local P v H=""; P=$(mktemp)
  for v in 1 2 3 4 5; do
    if [ -n "${PACKCMD:-}" ]; then $PACKCMD "$P"; else curl -sSfL --max-time 120 -o "$P" "$RPURL" </dev/null; fi && H=$(sha1sum "$P" | cut -d' ' -f1) && [ "$H" = "$RPSHA" ] && break
    echo "Download-Versuch $v ohne Erfolg"; sleep $((WARTE * 2))
  done
  rm -f "$P"; [ "$H" = "$RPSHA" ]
}
ALTSHA=a36fbd3c43f156835ec1073ca55ac659114dd8607b7db7bf7b33840a18e80473
NEUSHA=337ac1b6fffddcdf2c2d45f31ada1d7dbb4fd90440c2d5a464fe10466be1ab14
BLOCKSHA=ab3ba5dc8ecd00534ac71d8016adfa0a32a9a7c9dfaaebdc69835167f84e17d8
NJ=$S/serverwahl-neu.jar; BL=$S/update-hinweis.yml
EALT='DiscordInviteLink: "https://discord.gg/changethisintheconfig.yml"'
ENEU='DiscordInviteLink: "https://discord.gg/mHNSmCP4J7"'
jar() { echo $I/Minecraft${1}01/Minecraft/plugins/serverwahl-1.0.0.jar; }
dsrv() { echo $I/Minecraft${1}01/Minecraft/plugins/DiscordSRV/config.yml; }
sha() { sha256sum "$1" 2>/dev/null | cut -d' ' -f1; }
setze() { cp "$1" "$2.neu" && chown --reference="$2" "$2.neu" && mv -f "$2.neu" "$2"; }
hat() { [ "$(sha "$(jar Hub)")" = "$1" ] && [ "$(sha "$(jar SMP)")" = "$1" ]; }
block() { grep -c '^update-hinweis:' "$(cfg $1)"; }
einladung() { grep -cF "$ENEU" "$(dsrv $1)"; }
TABALT='Probleme? ITsCALLE96 oder Moderatoren im Discord'
TABNEU='Probleme? ITsCALLE96 im Discord ansprechen'
texte() { sed -i 's/ITsCALLE96 oder Moderatoren im Discord ansprechen/ITsCALLE96 im Discord ansprechen/; s/Ansprechpartner sind ITsCALLE96 und die Moderatoren\./Ansprechpartner ist ITsCALLE96./' "$1"; }
n=$(online); echo "Verbindungen am Proxy: $n"
for x in Hub SMP; do [ -f "$(cfg $x)" ] && [ -f "$(kvp $x)" ] && [ -f "$(jar $x)" ] && [ -f "$(dsrv $x)" ] || { echo "ABBRUCH: Dateien in $x fehlen"; exit 0; }; done
tabn() { grep -cF "$2" "$(cfg $1)"; }
if [ "$MODE" != zurueck ]; then
  if grep -q $RPSHA "$(kvp Hub)" && grep -q $RPSHA "$(kvp SMP)" && [ $(tabn Hub "$TABNEU")$(tabn SMP "$TABNEU") = 11 ] && hat $NEUSHA && [ "$(block SMP)" = 1 ]; then echo "schon eingespielt, nichts zu tun"; echo "FERTIG"; exit 0; fi
  for x in Hub SMP; do
    [ "$(tabn $x "$TABALT")" = 1 ] || { echo "ABBRUCH: Tab-Zeile in $x anders als erwartet, nichts geaendert"; exit 0; }
    grep -q "$ALTRPSHA" "$(kvp $x)" && [ "$(grep -cE '^Minecraft\.ResourcePack(URL|SHA1|ID)=' "$(kvp $x)")" = 3 ] || { echo "ABBRUCH: Resourcepack in $x anders als erwartet, nichts geaendert"; exit 0; }
    [ "$(block $x)" = 0 ] || { echo "ABBRUCH: in $x gibt es schon einen update-hinweis, nichts geaendert"; exit 0; }
  done
  hat $ALTSHA || { echo "ABBRUCH: auf dem Server liegt ein anderes Jar als erwartet, nichts geaendert"; exit 0; }
  [ "$(sha $NJ)" = "$NEUSHA" ] || { echo "ABBRUCH: neues Jar fehlt oder falsche Pruefsumme"; [ "$DRY" = 1 ] || exit 0; }
  [ "$(sha $BL)" = "$BLOCKSHA" ] || { echo "ABBRUCH: Textblock fehlt oder falsche Pruefsumme"; [ "$DRY" = 1 ] || exit 0; }
  if ! pack_pruefen; then echo "ABBRUCH: rp-v12 nicht abrufbar oder falsche Pruefsumme, nichts geaendert"; [ "$DRY" = 1 ] || exit 0; fi
else
  L=$(ls -d $S/vor-update-* 2>/dev/null | head -1); [ -n "$L" ] || { echo "ABBRUCH: keine Sicherung gefunden"; exit 0; }
  hat $NEUSHA || { echo "ABBRUCH: auf dem Server liegt inzwischen ein anderes Jar, nichts geaendert"; exit 0; }
fi
if [ "$DRY" = 1 ]; then
  echo "wuerde: SMP und Hub stoppen; Jar, Pack, Tab-Zeile, Ratsherrin, Bedrock-Text, Hinweisblock, Einladung aendern; starten"
  for x in Hub SMP; do echo "$x: Jar $(sha "$(jar $x)" | cut -c1-12), Tab-Zeile alt $(tabn $x "$TABALT"), Hinweisblock $(block $x), Einladungs-Platzhalter $(grep -cF "$EALT" "$(dsrv $x)")"; done
  echo "Ratsherrin: $(grep -c 'oder Moderatoren' "$F" 2>/dev/null); Bedrock: $(grep -c 'Moderatoren' "$G" 2>/dev/null)"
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
if offen 25567; then echo "ABBRUCH: Hub laeuft noch, nichts geaendert"; echo "start SMP: $(amp -s MinecraftSMP01)"; exit 0; fi
sleep $((WARTE * 3))
if [ "$MODE" != zurueck ]; then
  B=$S/vor-update-$(date +%m%d-%H%M%S); mkdir -p $B
  for x in Hub SMP; do
    cp -p "$(cfg $x)" $B/$x-config.yml; cp -p "$(kvp $x)" $B/$x.kvp; cp -p "$(jar $x)" $B/$x.jar; cp -p "$(dsrv $x)" $B/$x-discordsrv.yml
    setze $NJ "$(jar $x)" || echo "FEHLER: Jar $x nicht getauscht"
    if grep -qF "$EALT" "$(dsrv $x)"; then sed -i "s|$EALT|$ENEU|" "$(dsrv $x)"; else echo "Hinweis: Einladung in $x ist kein Platzhalter, unveraendert"; fi
    sed -i "s/$TABALT/$TABNEU/" "$(cfg $x)"
    sed -i "s|^\(Minecraft\.ResourcePackURL=\)[^\r]*|\1$RPURL|; s|^\(Minecraft\.ResourcePackSHA1=\)[^\r]*|\1$RPSHA|; s|^\(Minecraft\.ResourcePackID=\)[^\r]*|\1$RPID|" "$(kvp $x)"
  done
  cat $BL >> "$(cfg SMP)"
  if [ -f $F ]; then cp -p $F $B/ratsherrin.mcfunction; texte $F; else echo "ACHTUNG: Ratsherrin-Funktion nicht gefunden"; fi
  if [ -f $G ]; then cp -p $G $B/bedrock-de_de.json; texte $G; fi
  echo "Sicherung: $B"
else
  for x in Hub SMP; do
    cp -p $L/$x-config.yml "$(cfg $x)"; cp -p $L/$x.kvp "$(kvp $x)"; cp -p $L/$x-discordsrv.yml "$(dsrv $x)"
    setze $L/$x.jar "$(jar $x)" || echo "FEHLER: Jar $x nicht zurueckgesetzt"
  done
  [ -f $L/ratsherrin.mcfunction ] && cp -p $L/ratsherrin.mcfunction $F
  [ -f $L/bedrock-de_de.json ] && cp -p $L/bedrock-de_de.json $G
  echo "zurueck auf $L"
fi
echo "start Hub: $(amp -s MinecraftHub01)"
for i in $(seq 48); do offen 25567 && break; sleep $WARTE; done
if offen 25567; then echo "Port 25567 ok"; else echo "FEHLER Port 25567: Hub in AMP starten"; fi
echo "start SMP: $(amp -s MinecraftSMP01)"
for i in $(seq 48); do offen 25568 && break; sleep $WARTE; done
if offen 25568; then echo "Port 25568 ok"; else echo "FEHLER Port 25568: SMP in AMP starten"; fi
r=""; for i in $(seq 24); do r=$(rc tps) && [ -n "$r" ] && break; sleep $WARTE; done; echo "SMP ${r:-RCON antwortet nicht}"
for x in Hub SMP; do echo "$x: Pack $(grep -h '^resource-pack-sha1=' $I/Minecraft${x}01/Minecraft/server.properties 2>/dev/null | cut -d= -f2 | cut -c1-12), 'Moderatoren' in Tab-Zeile: $(grep -c 'oder Moderatoren' "$(cfg $x)")"; done
echo "Ratsherrin 'Moderatoren': $(grep -c 'oder Moderatoren' $F 2>/dev/null)"
for x in Hub SMP; do echo "$x: Jar $(sha "$(jar $x)" | cut -c1-12), Hinweisblock $(block $x), Einladung gesetzt $(einladung $x)"; done
echo "Ladefehler Plugin: $(cat $I/Minecraft{Hub,SMP}01/Minecraft/logs/latest.log 2>/dev/null | grep -acE 'Error occurred while enabling Serverwahl|Could not load .*serverwahl')"
nachher=$(rc 'serverwahl mission status' | sed 's/, aktive Spieler jetzt [0-9]*//')
if [ "$vorher" = "$nachher" ]; then echo "ok   Spendenstand unveraendert"; else echo "ACHTUNG: Spendenstand anders als vorher"; fi
echo "FERTIG"
exit 0
