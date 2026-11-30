#!/bin/bash
# Neustart Testlab, Teil 3 (laeuft auf dem Proxmox-Host, nur lesend): Gegencheck nach dem Einschalten.
set -u
VM=192.168.178.78
echo "== Host"; uptime -p; uname -r; pveversion
ethtool -k nic0 | grep -E '^(tcp-segmentation|generic-segmentation)'
PIN=$(proxmox-boot-tool kernel list 2>/dev/null | awk '/Pinned kernel/{getline; print}')
if [ "$(uname -r)" = "$PIN" ]; then echo "Kernel ok: es laeuft der gepinnte $PIN"; else echo "FEHLER Kernel: laeuft $(uname -r), gepinnt $PIN"; fi
echo "Karten-Haenger seit Boot: $(journalctl -k -b --no-pager | grep -c 'Hardware Unit Hang')"
echo "Link-Wechsel nic0 seit Boot (Zaehler): $(cat /sys/class/net/nic0/carrier_changes)"
echo "Ping Router:"; ping -c20 -i0.5 192.168.178.1 </dev/null | tail -2
echo "Fehlgeschlagene Dienste: $(systemctl --failed --no-legend | wc -l)"; systemctl --failed --no-legend
echo "nut/node-exporter/cpu: $(systemctl is-active nut-monitor prometheus-node-exporter cpu-powersave 2>&1 | paste -sd' ')"
qm status 200
echo "warte auf VM200 ..."
for i in $(seq 40); do ssh -o BatchMode=yes -o ConnectTimeout=5 root@$VM true </dev/null 2>/dev/null && break; sleep 8; done
ssh -o ConnectTimeout=8 root@$VM 'bash -s' <<'VMEND' || echo "FEHLER: VM200 nicht pruefbar"
set -u
I=/home/amp/.ampdata/instances; M=$I/MinecraftSMP01/Minecraft
offen() { (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null; }
echo "== VM200"; uptime -p; uname -r
for p in 25577 25567 25568; do for i in $(seq 36); do offen $p && break; sleep 5; done; if offen $p; then echo "Port $p ok"; else echo "FEHLER Port $p"; fi; done
echo "UDP Bedrock/Voice offen: $(ss -lnuH | grep -cE ':(19132|24454)[[:space:]]') (erwartet mindestens 2)"
echo "Gemeinsame Ordner: $(findmnt -rn -o TARGET | grep -E '^/home/amp/.*instances/Minecraft(Proxy|Hub|SMP)01/(geteilt|Minecraft/plugins/LuckPerms/yaml-storage)$' | sort -u | wc -l) von 5"
docker ps --format '{{.Names}} {{.Status}}'
echo "Fehlgeschlagene Dienste: $(systemctl --failed --no-legend | wc -l)"; systemctl --failed --no-legend
echo "restic/pflege/last/ufw/node-exporter: $(systemctl is-active mc-restic.timer mc-restic-pflege.timer mc-last.timer ufw prometheus-node-exporter | tr '\n' ' ')"
r=""; for i in $(seq 24); do r=$(python3 /usr/local/sbin/mc-rcon.py $M/server.properties tps </dev/null 2>/dev/null) && break; sleep 5; done
echo "SMP ${r:-RCON antwortet nicht}"
echo "LOD: $(grep -m1 -E '"minecraft:overworld": *[0-9]+' $M/plugins/LodServerSupport/lss-server-config.yaml)"
echo "Leitfaden-Datapack vorhanden: $(ls $M/world/datapacks | grep -cx leitfaden)"
sleep 20
echo "Java-Verbindungen zu Discord (:443): $(ss -tnpH state established | grep java | grep -cE '162.159.[0-9.]+]?:443')"
echo "== Versionen gegen den Stand vor dem Neustart"
if [ -f /root/neustart/vorher.txt ]; then
  { docker images --format '{{.Repository}}:{{.Tag}} {{.ID}}' | sort; dpkg-query -W -f='${Package} ${Version}\n' ampinstmgr
    find $I/Minecraft*/Minecraft -maxdepth 2 -name '*.jar' -type f -print0 | xargs -0 sha256sum | sort -k2; } > /tmp/neustart-nachher.txt
  if diff /root/neustart/vorher.txt /tmp/neustart-nachher.txt; then echo "AMP, Images, Server und Plugins unveraendert"; else echo "ABWEICHUNG bei den Versionen (siehe oben)"; fi
else echo "kein Vorher-Stand (Teil 1 noch nicht gelaufen)"; fi
VMEND
echo; echo "== Healthcheck"; tail -3 /var/log/mc-healthcheck.log
echo "Snapshots von VM200 bleiben liegen (loeschen nur nach Ruecksprache):"; qm listsnapshot 200
exit 0
