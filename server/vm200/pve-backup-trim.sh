#!/usr/bin/env bash
# Täglicher fstrim auf /mnt/pve-backup (Leitung 03.11.), als root auf dem PROXMOX-HOST (192.168.178.200). pve-backup ist ein Thin-LV im
# Pool pve/data; gelöschte vzdump-Dateien gibt es erst nach einem Trim an den Pool zurück. Der systemweite fstrim.timer läuft nur montags,
# dazwischen füllte sich der Pool schleichend (03.11.: 92,9 %). Neu: Timer täglich 05:30 (nach vzdump 02:00 und QNAP-Kopie 03:50), nur
# dieses Dateisystem. Kein discard-Mount (ändert fstab/Mount im laufenden Betrieb), der Wochen-Timer bleibt. Kein Neustart.
set -euo pipefail
findmnt -no FSTYPE /mnt/pve-backup | grep -qx ext4 || { echo "Abbruch: /mnt/pve-backup ist nicht als ext4 eingehängt"; exit 1; }
cat > /etc/systemd/system/pve-backup-trim.service <<'UNIT'
[Unit]
Description=fstrim /mnt/pve-backup (Thin-LV, gelöschte vzdump-Dateien freigeben)
RequiresMountsFor=/mnt/pve-backup
[Service]
Type=oneshot
ExecStart=/sbin/fstrim -v /mnt/pve-backup
Nice=19
IOSchedulingClass=idle
UNIT
cat > /etc/systemd/system/pve-backup-trim.timer <<'UNIT'
[Unit]
Description=fstrim /mnt/pve-backup täglich 05:30
[Timer]
OnCalendar=*-*-* 05:30:00
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now pve-backup-trim.timer
echo "Jetzt einmal trimmen:"; systemctl start pve-backup-trim.service; journalctl -u pve-backup-trim.service -n 3 --no-pager -o cat
lvs --noheadings -o lv_name,data_percent pve/data pve/pve-backup
systemctl list-timers pve-backup-trim.timer fstrim.timer --no-pager | head -4
exit 0
