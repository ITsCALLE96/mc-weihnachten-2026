# Baut last-einrichten.sh (VM200) und healthcheck-last.sh (Proxmox-Host) mit eingebetteten Dateien. Aufruf: python bauen.py <zielordner>
import base64, hashlib, os, sys
hier = os.path.dirname(os.path.abspath(__file__))
ziel = sys.argv[1]
b64 = lambda p: base64.encodebytes(open(p, "rb").read().replace(b"\r\n", b"\n")).decode()
vm = f"""#!/usr/bin/env bash
# Last-Messung VM200 einrichten (Pascal 03.11.): mc-last.py jede Minute (systemd-Timer), CSV nach /home/amp/mc-archiv/last/,
# Auswertung mc-last-auswertung.py. Kein Plugin, kein Neustart. Als root auf VM200. Quelle: server/vm200/last/
set -uo pipefail
base64 -d > /usr/local/sbin/mc-last.py <<'B64'
{b64(os.path.join(hier, "mc-last.py"))}B64
base64 -d > /usr/local/sbin/mc-last-auswertung.py <<'B64'
{b64(os.path.join(hier, "mc-last-auswertung.py"))}B64
chmod 755 /usr/local/sbin/mc-last.py /usr/local/sbin/mc-last-auswertung.py
python3 -m py_compile /usr/local/sbin/mc-last.py /usr/local/sbin/mc-last-auswertung.py && echo "Skripte ok"
mkdir -p /home/amp/mc-archiv/last && chown amp:amp /home/amp/mc-archiv/last
cat > /etc/systemd/system/mc-last.service <<'U'
[Unit]
Description=Last-Messung Minecraft (TPS/MSPT/Spieler/CPU/RAM/Netz), eine CSV-Zeile
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/mc-last.py
Nice=10
TimeoutStartSec=50
U
cat > /etc/systemd/system/mc-last.timer <<'U'
[Unit]
Description=Last-Messung Minecraft jede Minute
[Timer]
OnCalendar=*-*-* *:*:00
AccuracySec=1s
[Install]
WantedBy=timers.target
U
systemctl daemon-reload
systemctl enable --now mc-last.timer
echo "== erste Messung (ohne CPU/Netz, die brauchen zwei Messungen)"; /usr/local/sbin/mc-last.py || true
echo "warte 65 s auf die naechste Messung durch den Timer ..."; sleep 65
D=/home/amp/mc-archiv/last/$(date +%F).csv
echo "== $D"; tail -3 "$D" || true; ls -l "$D" || true
echo "== status/last.json"; cat /srv/ampdata/mc-netzwerk-geteilt/status/last.json; echo
systemctl list-timers mc-last.timer --no-pager | head -2
echo "== Auswertung heute"; /usr/local/sbin/mc-last-auswertung.py --ganz "$(date +%F)" || true
exit 0
"""
alt = "6d7a3ccb2bfeab0898668ffb2fffec05f8c84e8795cdb8a0cf5c1aee137e9922"
hc = os.path.join(hier, "..", "mc-healthcheck.py")
neu = hashlib.sha256(open(hc, "rb").read().replace(b"\r\n", b"\n")).hexdigest()
host = f"""#!/usr/bin/env bash
# mc-healthcheck.py mit Last-Alarm (MSPT > 50 bzw. Upload > 30 Mbit/s fuenf Minuten, Sperre 30 min) einspielen. Als root auf dem Proxmox-Host.
set -uo pipefail
F=/usr/local/sbin/mc-healthcheck.py
ist=$(sha256sum $F | cut -d' ' -f1)
if [ "$ist" = "{neu}" ]; then echo "schon neu"; else
  [ "$ist" = "{alt}" ] || echo "WARNUNG: Live-Fassung weicht vom bekannten Stand ab, Sicherung trotzdem angelegt"
  cp -p $F /root/mc-healthcheck.py.vor-last-$(date +%m%d-%H%M)
  T=$(mktemp)
  base64 -d > "$T" <<'B64'
{b64(hc)}B64
  if python3 -m py_compile "$T"; then install -m 755 "$T" $F && echo "eingespielt"; else echo "FEHLER: Syntax, nichts geaendert"; fi
  rm -f "$T"
fi
echo "== ein Lauf von Hand"; python3 $F | tail -5 || true
exit 0
"""
for n, t in (("last-einrichten.sh", vm), ("healthcheck-last.sh", host)):
    open(os.path.join(ziel, n), "w", encoding="utf-8", newline="\n").write(t)
    print("ok", n)
