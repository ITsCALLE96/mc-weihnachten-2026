#!/bin/bash
# /sethome /home /spawn, Questbuch-Reiter Server-Info und Resourcepack rp-v9 einspielen (auf VM200 als root).
# Nur wenn niemand online ist; Neustart Hub + SMP. Probelauf: DRY=1   Zurueck: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}
JARSHA=670feed94c531dc7a0841cc2ca5e265788ba85d33c8655452dc1328d56bdfc2b
DPSHA=dbf757e9ac07319ac41af78e6fe95e80a5d3308accb069a56d1b5e7022ba9c84
URL=https://github.com/ITsCALLE96/mc-weihnachten-2026/releases/download/rp-v9/weihnachten-rp.zip
RPSHA=6c6cee893f57131055d21788774405df5815e2ff
RPID=c34da39f-5a11-4836-8bbe-627028b7f459
I=/home/amp/.ampdata/instances; S=/root/mcw-staging; M=$I/MinecraftSMP01/Minecraft
C=$M/plugins/Serverwahl/config.yml; DPD=$M/world/datapacks; NJ=$S/serverwahl-neu.jar; NT=$S/leitfaden-neu.tar.gz
amp() { su - amp -c "ampinstmgr $*" </dev/null 2>&1 | tail -1; }
offen() { (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null; }
online() { ss -Htn state established '( sport = :25577 )' | grep -vc ' 127\.0\.0\.1:'; }
rc() { python3 /usr/local/sbin/mc-rcon.py $M/server.properties "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g'; }
ab() { echo "ABBRUCH: $*"; [ "$DRY" = 1 ] || exit 0; }
n=$(online); echo "Verbindungen am Proxy: $n"
[ "$n" = 0 ] || { echo "ABBRUCH: es sind Spieler online"; exit 0; }
if [ "$MODE" != zurueck ]; then
  [ "$(sha256sum $NJ 2>/dev/null | cut -d' ' -f1)" = "$JARSHA" ] || ab "Plugin-Jar fehlt oder falsche Pruefsumme"
  [ "$(sha256sum $NT 2>/dev/null | cut -d' ' -f1)" = "$DPSHA" ] || ab "Datapack-Archiv fehlt oder falsche Pruefsumme"
  # Bis zu 5 Versuche: direkt nach dem Veroeffentlichen schlug der Download am 30.11. einmal fehl
  H=""; P=$(mktemp)
  for v in 1 2 3 4 5; do
    E=$(curl -sSfL --max-time 120 -o "$P" "$URL" </dev/null 2>&1) && H=$(sha1sum "$P" | cut -c1-40) && [ "$H" = "$RPSHA" ] && break
    echo "Download-Versuch $v ohne Erfolg: ${E:-falsche Pruefsumme $H}"; sleep 10
  done
  rm -f "$P"; echo "Pack-Download SHA1: ${H:-keiner}"
  [ "$H" = "$RPSHA" ] || ab "Pack nicht abrufbar oder falsche Pruefsumme (Zeile 1 gelaufen?)"
  [ -f $C ] && [ -d $DPD/leitfaden ] || ab "SMP-Dateien fehlen"
  for x in Hub SMP; do [ $(grep -cE '^Minecraft\.ResourcePack(URL|SHA1|ID)=' $I/Minecraft${x}01/MinecraftModule.kvp) = 3 ] || ab "AMP-Einstellungen in $x anders als erwartet"; done
else
  L=$(ls -d $S/vor-info-teleport-* 2>/dev/null | tail -1); [ -n "$L" ] || { echo "ABBRUCH: keine Sicherung gefunden"; exit 0; }
fi
if [ "$DRY" = 1 ]; then
  echo "wuerde: Hub+SMP stoppen; Jar, teleport-Config ($(grep -c '^teleport:' $C) vorhanden), Datapack ($(find $DPD/leitfaden -type f | wc -l) Dateien), Pack; starten"
  grep -h '^Minecraft\.ResourcePackSHA1=' $I/Minecraft{Hub,SMP}01/MinecraftModule.kvp; df -h /srv/ampdata | tail -1; exit 0
fi
[ "$(online)" = 0 ] || { echo "ABBRUCH: inzwischen ist jemand online"; exit 0; }
echo "stop SMP: $(amp -q MinecraftSMP01)"; echo "stop Hub: $(amp -q MinecraftHub01)"; sleep 15
if [ "$MODE" != zurueck ]; then
  B=$S/vor-info-teleport-$(date +%m%d-%H%M); mkdir -p $B
  for x in Hub SMP; do cp -p $I/Minecraft${x}01/Minecraft/plugins/serverwahl-1.0.0.jar $B/$x.jar; cp -p $I/Minecraft${x}01/MinecraftModule.kvp $B/$x.kvp; done
  cp -p $C $B/SMP-config.yml; cp -a $DPD/leitfaden $B/leitfaden
  for x in Hub SMP; do
    J=$I/Minecraft${x}01/Minecraft/plugins/serverwahl-1.0.0.jar; cp $NJ $J; chown amp:amp $J
    K=$I/Minecraft${x}01/MinecraftModule.kvp
    sed -i "s|^\(Minecraft\.ResourcePackURL=\)[^\r]*|\1$URL|; s|^\(Minecraft\.ResourcePackSHA1=\)[^\r]*|\1$RPSHA|; s|^\(Minecraft\.ResourcePackID=\)[^\r]*|\1$RPID|" $K; chown amp:amp $K
  done
  if ! grep -q '^teleport:' $C; then
    [ -z "$(tail -c1 $C)" ] || echo >> $C
    printf '%s\n' '' '# /sethome, /home, /spawn (Pascal 30.11.)' 'teleport:' '  aktiv: true' '  aufwaermzeit-sekunden: 5' '  home-abklingzeit-minuten: 10' \
      '  spawn-abklingzeit-minuten: 30' '  sethome-abklingzeit-minuten: 30' '  sethome-spawn-abstand: 150' >> $C
  fi
  chown amp:amp $C
  # Datapack erst vollstaendig entpacken, dann tauschen
  T=$S/leitfaden-entpackt; rm -rf $T; mkdir -p $T
  if tar xzf $NT -C $T && [ -f $T/leitfaden/pack.mcmeta ]; then rm -rf $DPD/leitfaden; cp -r $T/leitfaden $DPD/leitfaden; chown -R amp:amp $DPD/leitfaden; else echo "FEHLER beim Datapack, alter Stand bleibt"; fi
  echo "Sicherung: $B"
else
  for x in Hub SMP; do J=$I/Minecraft${x}01/Minecraft/plugins/serverwahl-1.0.0.jar; cp $L/$x.jar $J; chown amp:amp $J; cp -p $L/$x.kvp $I/Minecraft${x}01/MinecraftModule.kvp; done
  cp -p $L/SMP-config.yml $C; rm -rf $DPD/leitfaden; cp -a $L/leitfaden $DPD/leitfaden; echo "zurueck auf $L (homes.yml bleibt liegen)"
fi
echo "start Hub: $(amp -s MinecraftHub01)"; sleep 20; echo "start SMP: $(amp -s MinecraftSMP01)"
for p in 25567 25568; do for i in $(seq 48); do offen $p && break; sleep 5; done; if offen $p; then echo "Port $p ok"; else echo "FEHLER Port $p"; fi; done
r=""; for i in $(seq 24); do r=$(rc tps) && [ -n "$r" ] && break; sleep 5; done; echo "SMP ${r:-RCON antwortet nicht}"
for x in Hub SMP; do echo "$x Pack: $(grep -E '^resource-pack-sha1=' $I/Minecraft${x}01/Minecraft/server.properties)"; done
grep -a 'Serverwahl' $M/logs/latest.log | grep -aE 'Teleport|ERROR|Exception|homes' | cut -c1-160
echo "Ladefehler Plugin: $(grep -acE 'Error occurred while enabling Serverwahl|Could not load .*serverwahl' $M/logs/latest.log)"
echo "Ladefehler Datapack: $(grep -aE 'leitfaden' $M/logs/latest.log | grep -acE 'ERROR|Failed|Couldn.t')"
echo "Datapack-Dateien: $(find $DPD/leitfaden -type f | wc -l), Karten Server-Info: $(ls $DPD/leitfaden/data/leitfaden/advancement/info 2>/dev/null | wc -l)"
if [ "$MODE" != zurueck ]; then
  echo "== Weltspawn pruefen (X -16, Z 16): y229 soll failed sein (Boden), y230 und y231 passed (Luft)"
  rc "forceload add -16 16" >/dev/null; sleep 3
  for y in 229 230 231; do echo "y$y: $(rc "execute in minecraft:overworld if block -16 $y 16 minecraft:air")"; done
  rc "forceload remove -16 16" >/dev/null
fi
echo "FERTIG"
exit 0
