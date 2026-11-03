#!/usr/bin/env bash
# node-exporter auf dem Proxmox-Host "proxmox" (192.168.178.200) fuer das Homelab-Prometheus (LXC 105, .120), Pascal 03.11. Als root auf dem Host.
# Lauscht nur auf 192.168.178.200:9100, Proxmox-Firewall (host.fw) laesst nur .120 auf 9100 durch.
set -uo pipefail
IP=192.168.178.200; PROM=192.168.178.120
if ! dpkg -s prometheus-node-exporter >/dev/null 2>&1; then
  apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends prometheus-node-exporter >/dev/null && echo "installiert" || { echo "FEHLER: apt-get install"; exit 0; }
else echo "schon installiert"; fi
F=/etc/default/prometheus-node-exporter
grep -q "^ARGS=\"--web.listen-address=$IP:9100\"" $F || { cp -p $F $F.vor-mc-$(date +%m%d); sed -i "s|^ARGS=.*|ARGS=\"--web.listen-address=$IP:9100\"|" $F; }
systemctl enable -q prometheus-node-exporter; systemctl restart prometheus-node-exporter; sleep 2
ss -Htln | grep -E ':9100 ' || echo "FEHLER: lauscht nicht"
H=/etc/pve/nodes/$(hostname)/host.fw
if ! grep -q -- "-source $PROM -p tcp -dport 9100" $H; then
  cp -p $H /root/host.fw.vor-mc-$(date +%m%d-%H%M)
  python3 - $H "IN ACCEPT -source $PROM -p tcp -dport 9100 -log nolog # node-exporter Prometheus LXC105" <<'PY'
import sys
p, regel = sys.argv[1], sys.argv[2]
z = open(p).read().split("\n")
i = z.index("[RULES]")
z.insert(i + 2 if i + 1 < len(z) and z[i + 1] == "" else i + 1, regel)
open(p, "w").write("\n".join(z))
PY
fi
grep -n -A6 '^\[RULES\]' $H || true
pve-firewall compile >/dev/null 2>&1 && echo "pve-firewall compile ok" || echo "FEHLER: pve-firewall compile"
sleep 12; iptables-save | grep -c -- "--dport 9100" | sed 's/^/iptables-Regeln 9100: /' || true
curl -s --max-time 5 http://$IP:9100/metrics | grep -E '^node_load1 ' || echo "FEHLER: keine Antwort"
exit 0
