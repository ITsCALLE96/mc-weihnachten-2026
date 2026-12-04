#!/bin/bash
# Test fuer einspielen.sh mit nachgebauten Instanzordnern (kein Server). Aufruf: bash server/vm200/update-0412/test.sh
set -u
D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); F=0
printf jar-alt > $T/jar.alt
sed "s/^ALTSHA=.*/ALTSHA=$(sha256sum < $T/jar.alt | cut -d' ' -f1)/; s/^NEUSHA=.*/NEUSHA=$(printf jar-neu | sha256sum | cut -d' ' -f1)/; s/^RPSHA=.*/RPSHA=$(printf pack | sha1sum | cut -d' ' -f1)/; s/^RPID=.*/RPID=id-neu/" "$D/einspielen.sh" > $T/skript.sh
ALT=65a48b4bae55b9a7be0c5a0e08cb733d55231a77
printf '#!/bin/bash\necho "$*" >> %s/amp.log\n[ "$1" = -q ] && rm -f %s/l-$2\n[ "$1" = -s ] && touch %s/l-$2\necho Success\n' $T $T $T > $T/amp
printf '#!/bin/bash\n[ $1 = 25568 ] && x=SMP || x=Hub\n[ -f %s/l-Minecraft${x}01 ]\n' $T > $T/port
printf '#!/bin/bash\ncat %s/spieler\n' $T > $T/online
printf '#!/bin/bash\necho "ok $1"\n' > $T/rcon
packok() { printf '#!/bin/bash\nprintf pack > "$1"\n' > $T/packdl; }
chmod +x $T/amp $T/port $T/online $T/rcon; packok; chmod +x $T/packdl
neu() {
  rm -rf $T/i $T/s; : > $T/amp.log; touch $T/l-MinecraftHub01 $T/l-MinecraftSMP01; echo ${1:-0} > $T/spieler; packok; mkdir -p $T/s; printf jar-neu > $T/s/serverwahl-neu.jar; cp "$D/update-hinweis.yml" $T/s/
  for x in Hub SMP; do
    mkdir -p $T/i/Minecraft${x}01/Minecraft/plugins/Serverwahl
    y=$([ $x = Hub ] && echo hub || echo smp)
    git -C "$D" show bbaa22d:server/plugin-konfig/$y/plugins/Serverwahl/config.yml > $T/i/Minecraft${x}01/Minecraft/plugins/Serverwahl/config.yml
    cp $T/jar.alt $T/i/Minecraft${x}01/Minecraft/plugins/serverwahl-1.0.0.jar; mkdir -p $T/i/Minecraft${x}01/Minecraft/plugins/DiscordSRV
    printf 'DiscordInviteLink: "https://discord.gg/changethisintheconfig.yml"\nAnderes: 1\n' > $T/i/Minecraft${x}01/Minecraft/plugins/DiscordSRV/config.yml
    printf 'Minecraft.ResourcePackURL=alt\r\nMinecraft.ResourcePackSHA1=%s\r\nMinecraft.ResourcePackID=alt\r\n' $ALT > $T/i/Minecraft${x}01/MinecraftModule.kvp
  done
  P=$T/i/MinecraftHub01/Minecraft/world/datapacks/hub/data/hub/function/stand; mkdir -p $P; git -C "$D" show bbaa22d:spawn/datapack/hub/data/hub/function/stand/1.mcfunction > $P/1.mcfunction
  G=$T/i/MinecraftProxy01/Minecraft/plugins/Geyser-Velocity/locales/overrides; mkdir -p $G; git -C "$D" show bbaa22d:server/plugin-konfig/proxy/plugins/Geyser-Velocity/locales/overrides/de_de.json > $G/de_de.json
  rm -rf $T/orig; cp -r $T/i $T/orig
}
lauf() { I=$T/i S=$T/s AMPCMD=$T/amp PORTCMD=$T/port ONLINECMD=$T/online RCON=$T/rcon PACKCMD=$T/packdl WARTE=0 bash $T/skript.sh "$@" 2>&1; }
gleich() { diff -r $T/orig $T/i >/dev/null && echo gleich || echo anders; }
log() { tr '\n' ' ' < $T/amp.log; }
ist() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: erwartet [$3], ist [$2]"; F=1; fi; }
neu 1; a=$(lauf); ist "mit Spielern nichts" "$(gleich) $(log)" "gleich "
neu; a=$(DRY=1 lauf); ist "Probelauf aendert nichts" "$(gleich) $(log)" "gleich "
neu; a=$(lauf)
ist "nirgends mehr Moderatoren in Spielertexten" "$(cat $(find $T/i -name config.yml -o -name '*.mcfunction' -o -name de_de.json) | grep -cE 'oder Moderatoren|die Moderatoren')" "0"
ist "Tab-Zeile neu in beiden" "$(cat $(find $T/i -name config.yml) | grep -c 'Probleme? ITsCALLE96 im Discord ansprechen')" "2"
ist "Hub-Config genau eine Zeile anders" "$(diff $T/orig/MinecraftHub01/Minecraft/plugins/Serverwahl/config.yml $T/i/MinecraftHub01/Minecraft/plugins/Serverwahl/config.yml | grep -c '^>')" "1"
ist "Pack in beiden" "$(cat $T/i/Minecraft{Hub,SMP}01/MinecraftModule.kvp | grep -c 'rp-v12\|id-neu')" "4"
ist "Neustart nur Hub und SMP" "$(log)" "-q MinecraftSMP01 -q MinecraftHub01 -s MinecraftHub01 -s MinecraftSMP01 "
S1=$T/i/MinecraftSMP01/Minecraft/plugins; H1=$T/i/MinecraftHub01/Minecraft/plugins
ist "neues Jar in beiden" "$(cat $S1/serverwahl-1.0.0.jar $H1/serverwahl-1.0.0.jar)" "jar-neujar-neu"
ist "Hinweisblock nur im SMP" "$(grep -c '^update-hinweis:' $S1/Serverwahl/config.yml)$(grep -c '^update-hinweis:' $H1/Serverwahl/config.yml)" "10"
ist "SMP-Config entspricht dem Repo" "$(diff <(tr -d '\r' < $S1/Serverwahl/config.yml) <(tr -d '\r' < "$D/../../plugin-konfig/smp/plugins/Serverwahl/config.yml") | grep -c '^[<>]')" "0"
ist "Einladung in beiden" "$(cat $S1/DiscordSRV/config.yml $H1/DiscordSRV/config.yml | grep -c 'discord.gg/mHNSmCP4J7')" "2"
ist "endet FERTIG" "$(echo "$a" | tail -1)" "FERTIG"
: > $T/amp.log; a=$(lauf); ist "zweiter Lauf ohne Neustart" "$(log)" ""
a=$(lauf zurueck); ist "zurueck: alles wie vorher" "$(gleich)" "gleich"
neu; printf x > $T/i/MinecraftSMP01/Minecraft/plugins/serverwahl-1.0.0.jar; rm -rf $T/orig; cp -r $T/i $T/orig; a=$(lauf); ist "fremdes Jar: nichts" "$(gleich) $(log)" "gleich "
neu; printf x > $T/s/update-hinweis.yml; a=$(lauf); ist "falscher Textblock: nichts" "$(gleich) $(log)" "gleich "
neu; sed -i 's/changethisintheconfig.yml/eigener/' $T/i/Minecraft{Hub,SMP}01/Minecraft/plugins/DiscordSRV/config.yml; a=$(lauf); ist "eigene Einladung bleibt" "$(cat $T/i/Minecraft{Hub,SMP}01/Minecraft/plugins/DiscordSRV/config.yml | grep -c 'discord.gg/eigener')" "2"
neu; printf '#!/bin/bash\nexit 1\n' > $T/packdl; a=$(lauf); ist "Pack fehlt: nichts" "$(gleich) $(log)" "gleich "
neu; sed -i 's/oder Moderatoren/oder wer/' $T/i/MinecraftSMP01/Minecraft/plugins/Serverwahl/config.yml; rm -rf $T/orig; cp -r $T/i $T/orig; a=$(lauf); ist "fremde Tab-Zeile: nichts" "$(gleich) $(log)" "gleich "
rm -rf $T; exit $F
