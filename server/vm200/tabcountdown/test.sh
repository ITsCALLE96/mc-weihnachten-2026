#!/bin/bash
# Test fuer einspielen.sh mit nachgebauten Instanzordnern (kein Server). Aufruf: bash server/vm200/tabcountdown/test.sh
set -u
D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); F=0
h() { printf %s "$1" | sha256sum | cut -d' ' -f1; }
sed "s/^ALTSHA=.*/ALTSHA=$(h alt)/; s/^NEUSHA=.*/NEUSHA=$(h neu)/" "$D/einspielen.sh" > $T/skript.sh
# je Instanz ein Merker; HAENGT=<name> laesst sich nicht stoppen
printf '#!/bin/bash\necho "$*" >> %s/amp.log\n[ "$1" = -q ] && [ "$2" != "$HAENGT" ] && rm -f %s/l-$2\n[ "$1" = -s ] && touch %s/l-$2\necho Success\n' $T $T $T > $T/amp
printf '#!/bin/bash\n[ $1 = 25568 ] && x=SMP || x=Hub\n[ -f %s/l-Minecraft${x}01 ]\n' $T > $T/port
printf '#!/bin/bash\ncat %s/spieler\n' $T > $T/online
printf '#!/bin/bash\necho "ok $1"\n' > $T/rcon
chmod +x $T/amp $T/port $T/online $T/rcon
j() { echo $T/i/Minecraft${1}01/Minecraft/plugins/serverwahl-1.0.0.jar; }
neu() {
  rm -rf $T/i $T/s; : > $T/amp.log; touch $T/l-MinecraftHub01 $T/l-MinecraftSMP01; echo ${1:-0} > $T/spieler; mkdir -p $T/s; printf neu > $T/s/serverwahl-neu.jar
  for x in Hub SMP; do mkdir -p $(dirname $(j $x)); printf alt > $(j $x); done
}
lauf() { I=$T/i S=$T/s AMPCMD=$T/amp PORTCMD=$T/port ONLINECMD=$T/online RCON=$T/rcon WARTE=0 HAENGT=${H:-} bash $T/skript.sh "$@" 2>&1; }
jars() { cat $(j Hub) $(j SMP); }
log() { tr '\n' ' ' < $T/amp.log; }
ist() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: erwartet [$3], ist [$2]"; F=1; fi; }
neu 2; a=$(lauf); ist "mit Spielern nichts" "$(jars) $(log)" "altalt "
neu; a=$(DRY=1 lauf); ist "Probelauf aendert nichts" "$(jars) $(log)" "altalt "
neu; a=$(lauf); ist "Jars neu" "$(jars)" "neuneu"
ist "nur SMP und Hub neu gestartet" "$(log)" "-q MinecraftSMP01 -q MinecraftHub01 -s MinecraftHub01 -s MinecraftSMP01 "
ist "endet FERTIG" "$(echo "$a" | tail -1)" "FERTIG"
: > $T/amp.log; a=$(lauf); ist "zweiter Lauf ohne Neustart" "$(log)" ""
a=$(lauf zurueck); ist "zurueck: alte Jars" "$(jars)" "altalt"
neu; printf kaputt > $T/s/serverwahl-neu.jar; a=$(lauf); ist "falsches Jar: nichts" "$(jars) $(log)" "altalt "
neu; printf fremd > $(j SMP); a=$(lauf); ist "fremdes Jar auf dem Server: nichts" "$(jars) $(log)" "altfremd "
neu; H=MinecraftHub01; a=$(lauf); H=""; ist "Hub stoppt nicht: nichts getauscht, SMP wieder an" "$(jars) $(log)" "altalt -q MinecraftSMP01 -q MinecraftHub01 -s MinecraftSMP01 "
rm -rf $T; exit $F
