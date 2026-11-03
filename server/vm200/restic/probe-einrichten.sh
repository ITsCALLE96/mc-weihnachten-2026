#!/usr/bin/env bash
# Wöchentliche Wiederherstellungs-Probe einrichten (Leitung 03.11.: vor dem Go-Live einmal, danach regelmäßig automatisch). Als root auf VM200.
# Installiert restore-test.sh als /usr/local/sbin/mc-restic-probe.sh, Dienst mc-restic-probe.service (Nice 19, IO gedrosselt) und Timer
# mittwochs 05:00. Ergebnis: /srv/ampdata/mc-netzwerk-geteilt/status/restic-restore.json (ok/zeit/text), Log journalctl -u mc-restic-probe.
# Mit Argument „jetzt“ zusätzlich sofort eine Probe. Kein Neustart.
set -euo pipefail
cat > /etc/systemd/system/mc-restic-probe.service <<'UNIT'
[Unit]
Description=restic-Wiederherstellungs-Probe SMP (Wegwerfkopie starten, 03.11.)
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/mc-restic-probe.sh
Nice=19
IOReadBandwidthMax=/srv/ampdata 40M
IOWriteBandwidthMax=/srv/ampdata 40M
TimeoutStartSec=1h
UNIT
cat > /etc/systemd/system/mc-restic-probe.timer <<'UNIT'
[Unit]
Description=restic-Wiederherstellungs-Probe wöchentlich
[Timer]
OnCalendar=Wed *-*-* 05:00:00
Persistent=false
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now mc-restic-probe.timer
systemctl list-timers mc-restic-probe.timer --no-pager | head -2
if [ "${1:-}" = jetzt ]; then systemctl start mc-restic-probe.service || true; journalctl -u mc-restic-probe.service --since -1h --no-pager -o cat | tail -15; fi
exit 0
