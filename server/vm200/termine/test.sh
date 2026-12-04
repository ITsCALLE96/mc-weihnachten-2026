#!/bin/bash
# Test fuer einspielen.sh mit nachgebauten Instanzordnern (kein Server). Aufruf: bash server/vm200/termine/test.sh
set -u
D="$(cd "$(dirname "$0")" && pwd)"; R="$D/../.."; T=$(mktemp -d); F=0
h() { printf %s "$1" | sha256sum | cut -d' ' -f1; }
sed "s/^JARSHA=.*/JARSHA=$(h neu)/; s/^FNSHA=.*/FNSHA=$(h fnneu)/; s/^GEYSHA=.*/GEYSHA=$(h geyneu)/; s/^RPSHA=.*/RPSHA=$(printf pack | sha1sum | cut -d' ' -f1)/; s/^RPID=.*/RPID=id-neu/" "$D/einspielen.sh" > $T/skript.sh
printf '#!/bin/bash\necho "$*" >> %s/amp.log\n[ "$1" = -q ] && rm -f %s/laeuft\n[ "$1" = -s ] && touch %s/laeuft\necho Success\n' $T $T $T > $T/amp
printf '#!/bin/bash\n[ -f %s/laeuft ]\n' $T > $T/port
printf '#!/bin/bash\ncat %s/spieler\n' $T > $T/online
printf '#!/bin/bash\necho "ok $1"\n' > $T/rcon
packok() { printf '#!/bin/bash\nprintf pack > "$1"\n' > $T/packdl; }
chmod +x $T/amp $T/port $T/online $T/rcon; packok; chmod +x $T/packdl
c() { echo $T/i/Minecraft${1}01/Minecraft/plugins/Serverwahl/config.yml; }
neu() {
  rm -rf $T/i $T/s; : > $T/amp.log; touch $T/laeuft; echo ${1:-0} > $T/spieler; packok
  mkdir -p $T/s; printf neu > $T/s/serverwahl-neu.jar; printf fnneu > $T/s/setzen_3-neu.mcfunction; printf geyneu > $T/s/geyser-neu.json
  for x in Hub SMP; do
    M=$T/i/Minecraft${x}01/Minecraft; mkdir -p $M/plugins/Serverwahl $M/logs; printf alt > $M/plugins/serverwahl-1.0.0.jar
    y=$(echo $x | tr 'HS' 'hs' | sed 's/sMP/smp/')
    # Stand vor der Aenderung: Config aus dem Repo mit den alten Terminen
    sed 's/zeitpunkt: "2026-12-05T18:00"/zeitpunkt: "2026-12-11T18:00"/; s/zeitpunkt: "2026-12-12T18:00"/zeitpunkt: "2026-12-18T18:00"/' "$R/plugin-konfig/$y/plugins/Serverwahl/config.yml" > $(c $x)
    printf 'Minecraft.ResourcePackURL=alt\r\nMinecraft.ResourcePackSHA1=alt\r\nMinecraft.ResourcePackID=alt\r\n' > $T/i/Minecraft${x}01/MinecraftModule.kvp
  done
  P=$T/i/MinecraftSMP01/Minecraft/world/datapacks/leitfaden/data/leitfaden/function/phase; mkdir -p $P; printf fnalt > $P/setzen_3.mcfunction
  G=$T/i/MinecraftProxy01/Minecraft/plugins/Geyser-Velocity/locales/overrides; mkdir -p $G; printf geyalt > $G/de_de.json
  rm -rf $T/orig; cp -r $T/i $T/orig
}
lauf() { I=$T/i S=$T/s AMPCMD=$T/amp PORTCMD=$T/port ONLINECMD=$T/online RCON=$T/rcon PACKCMD=$T/packdl UDPCMD=true WARTE=0 bash $T/skript.sh "$@" 2>&1; }
gleich() { diff -r $T/orig $T/i >/dev/null && echo gleich || echo anders; }
ist() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: erwartet [$3], ist [$2]"; F=1; fi; }
z() { echo "$(grep -cE 'zeitpunkt: "2026-12-(05|12)T18:00"' $(c Hub)) $(grep -cE 'zeitpunkt: "2026-12-(05|12)T18:00"' $(c SMP))"; }
neu 3; a=$(lauf); ist "mit Spielern nichts" "$(gleich) $(wc -l < $T/amp.log)" "gleich 0"
neu; a=$(DRY=1 lauf); ist "Probelauf aendert nichts" "$(gleich) $(wc -l < $T/amp.log)" "gleich 0"
neu; a=$(lauf)
ist "Jars neu" "$(cat $T/i/Minecraft{Hub,SMP}01/Minecraft/plugins/serverwahl-1.0.0.jar)" "neuneu"
ist "je zwei neue Termine" "$(z)" "2 2"
ist "Config sonst unveraendert" "$(diff $T/orig/MinecraftSMP01/Minecraft/plugins/Serverwahl/config.yml $(c SMP) | grep -c '^>')" "2"
ist "Phase-3-Termin bleibt" "$(grep -c '2026-12-15T18:00' $(c SMP))" "1"
ist "Pack in beiden" "$(cat $T/i/Minecraft{Hub,SMP}01/MinecraftModule.kvp | grep -c 'rp-v11\|id-neu')" "4"
ist "setzen_3 und Bedrock neu" "$(cat $T/i/MinecraftSMP01/Minecraft/world/datapacks/leitfaden/data/leitfaden/function/phase/setzen_3.mcfunction $T/i/MinecraftProxy01/Minecraft/plugins/Geyser-Velocity/locales/overrides/de_de.json)" "fnneugeyneu"
ist "Neustart aller drei, Proxy zuerst an" "$(tr '\n' ' ' < $T/amp.log)" "-q MinecraftSMP01 -q MinecraftHub01 -q MinecraftProxy01 -s MinecraftProxy01 -s MinecraftHub01 -s MinecraftSMP01 "
ist "endet FERTIG" "$(echo "$a" | tail -1)" "FERTIG"
: > $T/amp.log; a=$(lauf); ist "zweiter Lauf ohne Neustart" "$(wc -l < $T/amp.log)" "0"
a=$(lauf zurueck); ist "zurueck: alles wie vorher" "$(gleich)" "gleich"
neu; printf kaputt > $T/s/serverwahl-neu.jar; a=$(lauf); ist "falsches Jar: nichts" "$(gleich) $(wc -l < $T/amp.log)" "gleich 0"
neu; printf '#!/bin/bash\nexit 1\n' > $T/packdl; a=$(lauf); ist "Pack fehlt: nichts" "$(gleich) $(wc -l < $T/amp.log)" "gleich 0"
neu; sed -i 's/2026-12-11T18:00/2026-12-10T18:00/' $(c Hub); rm -rf $T/orig; cp -r $T/i $T/orig; a=$(lauf); ist "fremde Termine: nichts" "$(gleich) $(wc -l < $T/amp.log)" "gleich 0"
rm -rf $T; exit $F
