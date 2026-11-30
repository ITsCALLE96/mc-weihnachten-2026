#!/bin/bash
# /sethome, /home, /spawn einspielen (auf VM200 als root). Nur wenn niemand online ist: neues serverwahl-Jar auf Hub und SMP,
# Config-Abschnitt teleport im SMP, Neustart Hub + SMP. Probelauf: DRY=1   Zurueck: Argument zurueck
set -u
DRY=${DRY:-0}; MODE=${1:-neu}; SHA=670feed94c531dc7a0841cc2ca5e265788ba85d33c8655452dc1328d56bdfc2b
I=/home/amp/.ampdata/instances; S=/root/mcw-staging; NEU=$S/serverwahl-neu.jar; M=$I/MinecraftSMP01/Minecraft
C=$M/plugins/Serverwahl/config.yml
amp() { su - amp -c "ampinstmgr $*" </dev/null 2>&1 | tail -1; }
offen() { (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null; }
online() { ss -Htn state established '( sport = :25577 )' | grep -vc ' 127\.0\.0\.1:'; }
rc() { python3 /usr/local/sbin/mc-rcon.py $M/server.properties "$1" </dev/null 2>/dev/null | sed 's/\xc2\xa7.//g'; }
n=$(online); echo "Verbindungen am Proxy: $n"
[ "$n" = 0 ] || { echo "ABBRUCH: es sind Spieler online"; exit 0; }
if [ "$MODE" != zurueck ]; then
  [ -s $NEU ] && [ "$(sha256sum $NEU | cut -d' ' -f1)" = "$SHA" ] || { echo "ABBRUCH: neues Jar fehlt oder Pruefsumme falsch"; [ "$DRY" = 1 ] || exit 0; }
  [ -f $C ] || { echo "ABBRUCH: SMP-Config fehlt"; exit 0; }
else
  L=$(ls -d $S/vor-teleport-* 2>/dev/null | tail -1); [ -n "$L" ] || { echo "ABBRUCH: keine Sicherung gefunden"; exit 0; }
fi
if [ "$DRY" = 1 ]; then
  echo "wuerde: Jar auf Hub/SMP, teleport-Abschnitt ($(grep -c '^teleport:' $C) vorhanden), Neustart Hub + SMP"
  ls -l $I/Minecraft{Hub,SMP}01/Minecraft/plugins/serverwahl-1.0.0.jar; exit 0
fi
echo "stop SMP: $(amp -q MinecraftSMP01)"; echo "stop Hub: $(amp -q MinecraftHub01)"; sleep 15
if [ "$MODE" != zurueck ]; then
  B=$S/vor-teleport-$(date +%m%d-%H%M); mkdir -p $B
  for x in Hub SMP; do cp -p $I/Minecraft${x}01/Minecraft/plugins/serverwahl-1.0.0.jar $B/$x.jar; done; cp -p $C $B/SMP-config.yml
  for x in Hub SMP; do J=$I/Minecraft${x}01/Minecraft/plugins/serverwahl-1.0.0.jar; cp $NEU $J; chown amp:amp $J; done
  if ! grep -q '^teleport:' $C; then
    [ -z "$(tail -c1 $C)" ] || echo >> $C
    printf '%s\n' '' '# /sethome, /home, /spawn (Pascal 30.11.)' 'teleport:' '  aktiv: true' '  aufwaermzeit-sekunden: 5' '  home-abklingzeit-minuten: 10' \
      '  spawn-abklingzeit-minuten: 30' '  sethome-abklingzeit-minuten: 30' '  sethome-spawn-abstand: 150' >> $C
  fi
  chown amp:amp $C; echo "Sicherung: $B"
else
  for x in Hub SMP; do J=$I/Minecraft${x}01/Minecraft/plugins/serverwahl-1.0.0.jar; cp $L/$x.jar $J; chown amp:amp $J; done
  cp $L/SMP-config.yml $C; chown amp:amp $C; echo "zurueck auf $L (homes.yml bleibt liegen)"
fi
echo "start Hub: $(amp -s MinecraftHub01)"; sleep 20; echo "start SMP: $(amp -s MinecraftSMP01)"
for p in 25567 25568; do for i in $(seq 48); do offen $p && break; sleep 5; done; if offen $p; then echo "Port $p ok"; else echo "FEHLER Port $p"; fi; done
r=""; for i in $(seq 24); do r=$(rc tps) && [ -n "$r" ] && break; sleep 5; done; echo "SMP ${r:-RCON antwortet nicht}"
grep -a 'Serverwahl' $M/logs/latest.log | grep -aE 'Teleport|ERROR|Exception|homes' | cut -c1-160
grep -acE 'Error occurred while enabling Serverwahl|Could not load .*serverwahl' $M/logs/latest.log | sed 's/^/Ladefehler: /'
if [ "$MODE" != zurueck ]; then
  echo "== Weltspawn pruefen (X -16, Z 16): y229 soll belegt sein, y230/231 Luft"
  rc "forceload add -16 16" >/dev/null; sleep 3
  for y in 229 230 231; do echo "y$y Luft? $(rc "execute in minecraft:overworld if block -16 $y 16 minecraft:air")"; done
  rc "forceload remove -16 16" >/dev/null
fi
echo "FERTIG"
exit 0
