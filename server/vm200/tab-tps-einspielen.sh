#!/usr/bin/env bash
# TPS/MSPT im Tab-Fuss (Pascal 12.11.): neues serverwahl-Jar + Tab-Config in Hub und SMP einspielen, Neustart nur ohne Spieler.
# Als root auf VM200 (ASCII-only). Jar liegt vorher als /root/mcw-staging/serverwahl-neu.jar (Huelle tab-tps-einspielen.ps1).
# Sichert altes Jar und Config nach /root/mcw-staging/ (-vor-tab-tps). Config-Patch ist idempotent (nur wenn servername fehlt).
set -uo pipefail
I=/home/amp/.ampdata/instances
S=/root/mcw-staging
NEU=$S/serverwahl-neu.jar
[ -s "$NEU" ] || { echo "ABBRUCH: $NEU fehlt"; exit 0; }
[ -n "${SHA:-}" ] && [ "$(sha256sum "$NEU" | cut -d' ' -f1)" != "$SHA" ] && { echo "ABBRUCH: Pruefsumme falsch"; exit 0; }
# Erst pruefen, dann aendern: ein Jar im laufenden Server zu ueberschreiben kann ihn abstuerzen lassen (PA 12.11.)
vorher=$(ss -Htn state established '( sport = :25577 )' | grep -vc ' 127\.0\.0\.1:' || true)
[ "${vorher:-1}" -gt 0 ] && { echo "ABBRUCH: $vorher Verbindungen am Proxy, nichts geaendert. Spaeter erneut starten."; exit 0; }
for inst in MinecraftHub01 MinecraftSMP01; do
  P=$I/$inst/Minecraft/plugins
  C=$P/Serverwahl/config.yml
  [ -f "$C" ] || { echo "ABBRUCH: $C fehlt"; exit 0; }
  cp -p "$P/serverwahl-1.0.0.jar" "$S/serverwahl-$inst-vor-tab-tps.jar"
  cp -p "$C" "$S/config-$inst-vor-tab-tps.yml"
  case $inst in MinecraftHub01) NAME=Hub;; *) NAME=SMP;; esac
  python3 - "$C" "$NAME" <<'PY' || { echo "ABBRUCH: Config-Patch $inst fehlgeschlagen"; exit 0; }
import sys
p, name = sys.argv[1], sys.argv[2]
z = open(p, encoding="utf-8").read().split("\n")
t = z.index("tab-liste:")
if any(l.startswith("  servername:") for l in z[t:t + 6]):
    print("%s: Config schon gepatcht" % name); sys.exit(0)
z[t + 2:t + 2] = ["  # Platzhalter <tps> (1 min), <mspt>, <server> in kopf/fuss, farbig nach Wert, alle 5 s neu (Pascal 12.11.)",
                  "  servername: " + name, "  aktualisierung-sekunden: 5"]
f = next(i for i in range(t, len(z)) if z[i].startswith("  fuss:"))
end = f + 1
while end < len(z) and z[end].startswith("    - "):
    end += 1
z[end:end] = ['    - "<gray>TPS <tps> <dark_gray>\u00b7 <gray><mspt> ms"']
open(p, "w", encoding="utf-8").write("\n".join(z))
print("%s: Config gepatcht" % name)
PY
  cp "$NEU" "$P/serverwahl-1.0.0.jar"
  chown amp:amp "$P/serverwahl-1.0.0.jar" "$C"
  echo "$inst: Jar eingespielt ($(stat -c %s "$P/serverwahl-1.0.0.jar") Bytes)"
done
online=$(ss -Htn state established '( sport = :25577 )' | grep -vc ' 127\.0\.0\.1:' || true)
if [ "${online:-1}" -gt 0 ]; then
  echo "HINWEIS: $online Verbindungen am Proxy - KEIN Neustart. Jar und Config greifen beim naechsten Neustart (neustart-jetzt.sh)."
  exit 0
fi
echo "Niemand online: Neustart"
bash $S/neustart-jetzt.sh 2 </dev/null
exit 0
