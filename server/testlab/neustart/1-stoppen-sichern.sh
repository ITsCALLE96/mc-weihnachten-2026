#!/bin/bash
# Neustart Testlab, Teil 1 (laeuft auf dem Proxmox-Host): Spieler warnen, SMP sichern, alle AMP-Instanzen sauber stoppen,
# Snapshot von VM200. Startet und installiert nichts. Argument: Minuten Vorwarnung (Standard 5).  Probelauf: DRY=1
set -u
MIN=${1:-5}; DRY=${DRY:-0}; VM=192.168.178.78; D=/root/neustart
stop() { echo; echo "ABBRUCH: $*"; exit 0; }
H=$((10#$(date +%H%M)))
{ [ $H -ge 145 ] && [ $H -le 430 ]; } && stop "Sicherungsfenster 01:45-04:30"
pgrep -x vzdump >/dev/null && stop "es laeuft gerade ein vzdump"
exec 9>/run/neustart-teil1.lock; flock -n 9 || stop "Teil 1 laeuft schon in einem anderen Fenster"
[ "$DRY" = 0 ] && [ -f $D/teil1-ok ] && [ $(( $(date +%s) - $(cat $D/teil1-ok) )) -lt 7200 ] && stop "Teil 1 ist bereits gelaufen (vor weniger als 2 Stunden)"
SNAP=vor-neustart-$(date +%m%d-%H%M)
ssh -o BatchMode=yes -o ConnectTimeout=8 root@$VM true </dev/null || stop "VM200 per SSH nicht erreichbar"
ssh root@$VM "DRY=$DRY MIN=$MIN bash -s" <<'VMEND' || stop "Schritt in VM200 fehlgeschlagen (oben nachsehen). Gestoppte Instanzen ggf. in AMP wieder starten."
set -u
I=/home/amp/.ampdata/instances; M=$I/MinecraftSMP01/Minecraft
amp() { su - amp -c "ampinstmgr $*" </dev/null 2>&1 | tail -1; }
rc() { python3 /usr/local/sbin/mc-rcon.py $M/server.properties "$1" </dev/null 2>/dev/null; }
sagen() { rc "tellraw @a {\"text\":\"[Server] $1\",\"color\":\"gold\"}"; echo "Ansage: $1"; }
n=$(rc list | grep -oE 'are [0-9]+' | grep -oE '[0-9]+'); echo "Spieler auf dem SMP: ${n:-unbekannt}"
if [ "${n:-1}" != 0 ] && [ "$DRY" = 0 ]; then
  sagen "Neustart in $MIN Minuten. Bitte bringt euch in Sicherheit."
  if [ "$MIN" -gt 1 ]; then sleep $(( (MIN-1)*60 )); sagen "Neustart in 1 Minute."; fi
  sleep 50; sagen "Neustart jetzt."; sleep 10
fi
{ docker images --format '{{.Repository}}:{{.Tag}} {{.ID}}' | sort; dpkg-query -W -f='${Package} ${Version}\n' ampinstmgr
  find $I/Minecraft*/Minecraft -maxdepth 2 -name '*.jar' -type f -print0 | xargs -0 sha256sum | sort -k2; } > /tmp/neustart-vorher.txt
echo "Versionsstand erfasst: $(wc -l < /tmp/neustart-vorher.txt) Zeilen"
if [ "$DRY" = 1 ]; then
  echo "wuerde: Proxy stoppen, restic-Sicherung, alle Instanzen stoppen. Laufend:"; docker ps --format '{{.Names}}' | grep '^AMP_'
  ls -l /usr/local/sbin/mc-restic-sicherung.sh; exit 0
fi
mkdir -p /root/neustart; cp /tmp/neustart-vorher.txt /root/neustart/vorher.txt
echo "stop Proxy: $(amp -q MinecraftProxy01)"
rc "save-all flush"; sleep 15
/usr/local/sbin/mc-restic-sicherung.sh </dev/null || { echo "restic fehlgeschlagen, Proxy wird wieder gestartet"; amp -s MinecraftProxy01; exit 1; }
for i in MinecraftSMP01 MinecraftHub01 MinecraftForeverWorld01 Minecraft101 Soulmask1001 Palworld1001 Windrose01; do echo "stop $i: $(amp -q $i)"; done
sleep 30
rest=$(docker ps --format '{{.Names}}' | grep '^AMP_' | grep -v ADS)
[ -z "$rest" ] || { echo "Noch aktiv: $rest"; exit 1; }
sync; echo "Alle Instanzen gestoppt"
VMEND
echo
echo "== Host-Einstellungen und Snapshot"
if [ "$DRY" = 1 ]; then
  echo "wuerde: /etc sichern, qm snapshot 200 $SNAP"; qm listsnapshot 200
  pvesm status 2>/dev/null | grep -E 'local-lvm|backup-lvm'; ls -t /mnt/pve-backup/dump/*.vma.zst | head -1; exit 0
fi
mkdir -p $D && tar czf $D/etc-host.tgz /etc 2>/dev/null; ls -l $D/etc-host.tgz
# Aeltere Snapshots bleiben liegen (Pascal 30.11.); loeschen erst nach Ruecksprache
qm snapshot 200 $SNAP --description "Vor Neustart/Updates $(date '+%F %H:%M')" || stop "Snapshot fehlgeschlagen"
date +%s > $D/teil1-ok
echo; echo "TEIL 1 OK - jetzt Teil 2."
exit 0
