#!/bin/bash
# Testlab-Netzwerkkarte: TSO/GSO aus gegen e1000e "Hardware Unit Hang" (29.11.). Kein Neustart. Argument: fix | zurueck
set -u
A=${1:-fix}
F=${F:-/etc/network/interfaces}
L='post-up /usr/sbin/ethtool -K nic0 tso off gso off'
if [ "$A" = zurueck ]; then
  ethtool -K nic0 tso on gso on
  sed -i '\#ethtool -K nic0 tso off gso off#d' "$F"
else
  [ -f "$F.vor-nic-2911" ] || cp -p "$F" "$F.vor-nic-2911"
  ethtool -K nic0 tso off gso off
  grep -q 'ethtool -K nic0 tso off' "$F" || sed -i "/^iface vmbr0 /,/bridge-fd/ s#^\([[:space:]]*\)bridge-fd.*#&\n\1$L#" "$F"
fi
echo "== Karte"; ethtool -k nic0 | grep -E '^(tcp-segmentation|generic-segmentation)'
echo "== Dauerhaft"; grep -n -A8 '^iface vmbr0' "$F"
sleep 5
echo "== Netz"; ping -c3 -W2 192.168.178.1 </dev/null | tail -2; ping -c2 -W2 192.168.178.78 </dev/null | tail -2
exit 0
