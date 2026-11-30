#!/bin/bash
# Startstand schuetzen (laeuft auf dem Proxmox-Host, kein Neustart, Server laufen weiter).
# Befund 30.11.: Die installierte restic-Pflege hatte kein --keep-tag, der Stand "start-27-11" wurde am 30.11. 04:30 entfernt.
# Dieses Skript ergaenzt die Ausnahme und markiert den Stand vom 27.11. 23:05 (vor der Eroeffnung) neu.  Probelauf: DRY=1
set -u
DRY=${DRY:-0}; VM=192.168.178.78
ssh -o ConnectTimeout=8 root@$VM "DRY=$DRY bash -s" <<'VMEND' || echo "FEHLER - oben nachsehen"
set -u
export RESTIC_REPOSITORY=/srv/ampdata/restic/smp RESTIC_PASSWORD_FILE=/root/.config/mc-restic/passwort RESTIC_CACHE_DIR=/root/.cache/restic
P=/usr/local/sbin/mc-restic-pflege.sh; ID=41f344a0
pgrep -f mc-restic >/dev/null && { echo "Gerade laeuft eine Sicherung, in ein paar Minuten erneut starten"; exit 1; }
restic snapshots --no-lock $ID --json </dev/null | grep -q '2026-11-27T23:05' || { echo "Stand $ID nicht gefunden"; exit 1; }
if [ "$DRY" = 1 ]; then echo "Stand $ID vorhanden. wuerde: Pflege-Skript ergaenzen und Tag setzen"; grep -n 'forget.*--tag smp' $P; exit 0; fi
[ -f $P.vor-keeptag ] || cp -p $P $P.vor-keeptag
grep -q -- '--keep-tag start-27-11' $P || sed -i '/restic forget .*--tag smp /s/$/ --keep-tag start-27-11/' $P
grep -n 'forget' $P; bash -n $P || { cp -p $P.vor-keeptag $P; echo "Syntaxfehler, zurueckgenommen"; exit 1; }
grep -q -- '--tag smp .*--keep-tag start-27-11' $P || { echo "Ausnahme fehlt"; exit 1; }
restic tag --add start-27-11 $ID </dev/null || exit 1
echo "== Stand mit Tag start-27-11"; restic snapshots --no-lock --tag start-27-11 --compact </dev/null
echo "== Probe: wuerde die Pflege ihn behalten?"
restic forget --no-lock --dry-run --host vm200 --tag smp --keep-hourly 48 --keep-daily 14 --keep-tag start-27-11 </dev/null | grep -E 'start-27-11|^keep|^remove'
VMEND
exit 0
