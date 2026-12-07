#!/usr/bin/env bash
# Tests ohne laufenden Server: gegen build/klassen (vorher build.sh) und die Bibliotheken eines gestarteten Paper-Ordners.
# Aufruf: [LUCKPERMS_JAR=<pfad>] test/test.sh <paper-ordner> [javac]   (Windows/Git-Bash: CP_TRENNER=";")
set -euo pipefail
paper="${1:?Aufruf: test.sh <paper-ordner> [javac]}"
javac="${2:-javac}"
hier="$(cd "$(dirname "$0")/.." && { pwd -W 2>/dev/null || pwd; })"   # Git-Bash: Windows-Pfad für javac
t="${CP_TRENNER:-:}"
cp="$hier/build/klassen$t${LUCKPERMS_JAR:+$LUCKPERMS_JAR$t}$(find "$paper/libraries" -name '*.jar' | tr '\n' "$t")"   # LuckPerms-API für ClansTest
rm -rf "$hier/build/test" && mkdir -p "$hier/build/test"
"$javac" --release 25 -encoding UTF-8 -cp "$cp" -d "$hier/build/test" "$hier"/test/*.java
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.WhitelistFreigabeTest   # javac → java
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.MissionNamenTest "$hier/../../spawn/mission.json"
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.MissionSkalierungTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.LetzterServerTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.TeleportRegelnTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.BestenlisteTest ${BESTENLISTE_JSON:-}
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.WinterGenerierungTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.LiveWerteTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.NeustartAnsageTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.TpsWaechterTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.TabAnzeigeTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.ClansTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.BestenlisteBefehlTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.WinterRaeumenTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.MissionAnzeigeTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.SchlafMeldungTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.RestzeitTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.UpdateHinweisTest "$hier/../plugin-konfig/smp/plugins/Serverwahl/config.yml"
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.BaumRegelnTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.XaeroWeltIdTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.ModKanaeleTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.ZweiKontenTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.SpawnElytraTest
"${javac%c}" -cp "$hier/build/test$t$cp" de.grahl.serverwahl.DrachenStaerkeTest
