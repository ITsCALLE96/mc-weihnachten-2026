#!/bin/bash
# Neustart Testlab, Teil 2 (laeuft auf dem Proxmox-Host): bei "mit-updates" VM200 (Debian, ohne Docker/AMP/tzdata) und Host
# aktualisieren; in beiden Faellen VM200 herunterfahren und den Laptop AUSSCHALTEN. Kernel-Pin bleibt unveraendert.
# Argument: mit-updates | ohne-updates.  Probelauf: DRY=1
set -u
MODE=${1:-}; DRY=${DRY:-0}; VM=192.168.178.78; D=/root/neustart
stop() { echo; echo "ABBRUCH: $* - der Laptop wird NICHT ausgeschaltet."; exit 0; }
case "$MODE" in mit-updates|ohne-updates) ;; *) stop "Argument mit-updates oder ohne-updates";; esac
export DEBIAN_FRONTEND=noninteractive
if [ "$DRY" = 0 ]; then
  [ -f $D/teil1-ok ] && [ $(( $(date +%s) - $(cat $D/teil1-ok) )) -lt 7200 ] || stop "Teil 1 fehlt oder ist aelter als 2 Stunden"
fi
if [ $MODE = mit-updates ]; then
  echo "== VM200: Updates"
  ssh root@$VM "DRY=$DRY bash -s" <<'VMEND' || stop "Updates in VM200 fehlgeschlagen"
set -u
export DEBIAN_FRONTEND=noninteractive
HALT="docker-ce docker-ce-cli docker-ce-rootless-extras containerd.io docker-buildx-plugin docker-compose-plugin tzdata ampinstmgr"
if [ "$DRY" = 0 ]; then apt-get update -qq </dev/null || exit 1; fi
VORHER=$(apt-mark showhold)
if [ "$DRY" = 0 ]; then
  apt-mark hold $HALT </dev/null >/dev/null || exit 1
  SIM=$(apt-get -s dist-upgrade </dev/null)
else
  SIM=$(apt-get -s -o Dir::State::status=/var/lib/dpkg/status dist-upgrade </dev/null | grep -vE '^(Inst|Conf) (docker|containerd|tzdata|ampinstmgr)')
fi
zurueck() { [ "$DRY" = 1 ] && return; for p in $HALT; do echo "$VORHER" | grep -qx "$p" || apt-mark unhold $p </dev/null >/dev/null; done; }
echo "$SIM" | awk '/^Inst/{printf "%s ", $2} END{print ""}'
if echo "$SIM" | grep -qE '^Remv|^Inst (docker|containerd|ampinstmgr|tzdata)'; then echo "Unerwartet: Entfernen oder gesperrtes Paket"; zurueck; exit 1; fi
r=0
if [ "$DRY" = 0 ]; then apt-get -y -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold dist-upgrade </dev/null || r=1; fi
zurueck; echo "Paketsperren danach: $(apt-mark showhold | tr '\n' ' ')"
[ $r = 0 ] && [ -z "$(dpkg --audit)" ]
VMEND
  echo "== Host: Updates pruefen"
  if [ "$DRY" = 0 ]; then apt-get update -qq </dev/null || stop "apt update auf dem Host fehlgeschlagen"; fi
  SIM=$(apt-get -s dist-upgrade </dev/null); echo "$SIM" | grep -cE '^Inst' | sed 's/$/ Pakete/'
  echo "$SIM" | grep -E '^Remv' && stop "der Host wuerde Pakete entfernen"
fi
PIN=$(proxmox-boot-tool kernel list 2>/dev/null | awk '/Pinned kernel/{getline; print}')
echo "Gepinnter Kernel: $PIN"
[ -n "$PIN" ] && [ -f "/boot/vmlinuz-$PIN" ] || stop "gepinnter Kernel fehlt in /boot"
grep -q 'ethtool -K nic0 tso off gso off' /etc/network/interfaces || stop "Netzwerkschutz fehlt in /etc/network/interfaces"
if [ "$DRY" = 1 ]; then echo "wuerde: VM200 herunterfahren, ggf. Host aktualisieren, poweroff"; qm status 200; exit 0; fi
echo "== VM200 herunterfahren"
qm shutdown 200 --timeout 180 || stop "VM200 faehrt nicht sauber herunter"
if [ $MODE = mit-updates ]; then
  echo "== Host: Updates installieren (Fenster offen lassen)"
  apt-get -y -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold dist-upgrade </dev/null || stop "Host-Update fehlgeschlagen. VM wieder starten mit: qm start 200"
  [ -z "$(dpkg --audit)" ] || stop "dpkg meldet unfertige Pakete. VM wieder starten mit: qm start 200"
  PIN2=$(proxmox-boot-tool kernel list 2>/dev/null | awk '/Pinned kernel/{getline; print}')
  [ "$PIN2" = "$PIN" ] && [ -f "/boot/vmlinuz-$PIN" ] || stop "Kernel-Pin veraendert. VM wieder starten mit: qm start 200"
  grep -q 'ethtool -K nic0 tso off gso off' /etc/network/interfaces || stop "Netzwerkschutz nach dem Update weg. VM wieder starten mit: qm start 200"
fi
rm -f $D/teil1-ok
echo
echo "TEIL 2 OK. Der Laptop schaltet sich jetzt AUS. Wenn er dunkel ist: 30 Sekunden warten, Einschaltknopf druecken."
sleep 5
poweroff
exit 0
