#!/bin/bash
# VM200: node-exporter startet nach einem Neustart zu frueh (bindet an 192.168.178.78, bevor die Adresse da ist, 30.11.).
# Ergaenzt einen Systemd-Zusatz (alle 10 s neu versuchen) und startet nur diesen Dienst. Minecraft bleibt unberuehrt.  Probelauf: DRY=1
set -u
DRY=${DRY:-0}; VM=192.168.178.78
ssh -o ConnectTimeout=8 root@$VM "DRY=$DRY bash -s" <<'VMEND' || echo "FEHLER - oben nachsehen"
set -u
D=/etc/systemd/system/prometheus-node-exporter.service.d
if [ "$DRY" = 1 ]; then echo "wuerde: $D/warte-auf-netz.conf anlegen, Dienst neu starten"; systemctl is-active prometheus-node-exporter; ls $D 2>/dev/null; exit 0; fi
mkdir -p $D
printf '%s\n' '[Unit]' 'Wants=network-online.target' 'After=network-online.target' 'StartLimitIntervalSec=0' '' '[Service]' 'Restart=on-failure' 'RestartSec=10' > $D/warte-auf-netz.conf
systemctl daemon-reload </dev/null && systemctl reset-failed prometheus-node-exporter </dev/null; systemctl restart prometheus-node-exporter </dev/null; sleep 3
echo "Dienst: $(systemctl is-active prometheus-node-exporter)"
echo "Messwerte: $(curl -s -m 5 http://192.168.178.78:9100/metrics </dev/null | grep -c '^node_') Zeilen"
echo "Fehlgeschlagene Dienste: $(systemctl --failed --no-legend | wc -l)"
VMEND
exit 0
