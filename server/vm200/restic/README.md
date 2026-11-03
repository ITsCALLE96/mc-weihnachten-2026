# SMP-Sicherung mit restic (seit 03.11., ersetzt die stündlichen AMP-Vollsicherungen)

**Warum:** Am 02.11. von 23:41 bis 23:45 lag das SMP bei 2–4 TPS, genau während der stündlichen AMP-Sicherung. AMP las jede Stunde die ganze
Welt (15 GB) und packte sie in 4 min zu einem 7,9-GB-Zip auf derselben Platte, ohne Drossel. Pascal 03.11.: „auf jeden Fall nur inkrementell“.
Die Leitung hat den AMP-Zeitplan-Trigger der SMP-Sicherung am 03.11. abgeschaltet. Hub und andere Instanzen behalten ihre AMP-Sicherung.

## Ablauf je Lauf (`mc-restic-sicherung.sh`, Dienst `mc-restic.service`, Timer stündlich :05)

1. RCON `save-off`, dann `save-all flush` (Welt vollständig auf der Platte, danach schreibt der Server nichts mehr in die Regionen)
2. `restic backup` – liest nur geänderte Dateien, speichert nur neue Blöcke (dedupliziert, komprimiert)
3. RCON `save-on` – immer, auch bei Fehler oder Abbruch (trap)
4. Ohne RCON (Server aus, RCON noch nicht aktiv) wird trotzdem gesichert, der Stand bekommt den Tag `ohne-save-off`

**Gesichert:** `world` (ohne `world/lss-lod`, abgeleitete LOD-Daten), `plugins` (ohne `prism/prism.db*`, `GrimAC/data`, `*/libs`), `config`,
`server.properties`, `bukkit.yml`, `spigot.yml`, `usercache.json`, `whitelist.json`, `ops.json`, dazu der gemeinsame Ordner
`/srv/ampdata/mc-netzwerk-geteilt` (LuckPerms, Whitelist, Status; ohne die TPS-Statusdateien). Prism kommt nachts als konsistente Kopie.

**Drossel (cgroup v2, weil der Platten-Scheduler `none` ist und `ionice` nicht wirkt):** `IOReadBandwidthMax`/`IOWriteBandwidthMax` 30 MB/s
auf `/srv/ampdata`, `Nice=19`, `CPUQuota=100%` (eine CPU), `MemoryMax=3G`. Ziel: TPS ≥ 19,5 während des Laufs bei Spielern online.
Das Skript schreibt TPS/MSPT/Spieler alle 20 s ins Journal (`journalctl -u mc-restic`), damit das messbar ist. Dauert ein Lauf nur Sekunden,
kann der Timer auf 30 min (`*:05,35`).

## Pflege (`mc-restic-pflege.sh`, Dienst `mc-restic-pflege.service`, täglich 04:30)

Prism-Datenbank per SQLite-Backup-API kopieren und sichern (Tag `prism`), dann `forget` (SMP: 48 stündliche, 14 tägliche; Prism: 14 tägliche),
`prune`, sonntags `restic check`.

## Orte

| Was | Wo |
|---|---|
| Repo | `/srv/ampdata/restic/smp` (VM200, Platte sdb) |
| Passwort | `/root/.config/mc-restic/passwort` (nur root, 600). **Ohne Passwort sind die Sicherungen verloren** – Pascal legt eine Kopie in seinen Passwortmanager (`cat` von Hand), nie ins Repo/Vault/Chat |
| RCON | SMP `server.properties`: `enable-rcon=true`, nur `127.0.0.1:25575` (server-ip), Passwort zufällig, `broadcast-rcon-to-ops=false` |
| Skripte | `/usr/local/sbin/mc-rcon.py`, `mc-restic-sicherung.sh`, `mc-restic-pflege.sh` (Quelle hier) |

## Wiederherstellen

- Probe: `restore-test.sh` stellt den jüngsten Stand in eine Wegwerfkopie wieder her und startet dort ein Paper ohne Plugins (Container),
  prüft, dass die Welt lädt, und räumt auf. **Die Umstellung gilt erst nach einer grünen Probe als fertig.**
  Wöchentlich automatisch (`probe-einrichten.sh`: Timer Mi 05:00), Ergebnis in `mc-netzwerk-geteilt/status/restic-restore.json`
  (das Go-Live-Skript verlangt < 8 Tage). Eingespielt mit dem restic-Nachtrag, Argument `jetzt` startet die erste Probe sofort.
- Startstand: `startstand.sh` (auf VM200 `mc-restic-startstand.sh`) sichert nach Reset, Vorgenerieren und Go-Live-Prüfung mit dem Tag
  `start-27-11`. Die Pflege behält ihn immer (`--keep-tag start-27-11`).
- Ernstfall (SMP gestoppt): `restic snapshots --tag smp`, dann `restic restore <id> --target /` (stellt die Pfade an Ort und Stelle her) bzw.
  zuerst in einen Ordner und gezielt zurückkopieren; danach `chown -R amp:amp` auf die Instanz.

## Speicher und Alarm

- Der erste Lauf schreibt grob 8–10 GB, danach je Lauf nur die Änderungen. Die VM-Platte liegt im Thinpool des Hosts (03.11.: 92,9 %),
  deshalb erste Sicherung erst nach dem Aufräumen der AMP-Zips und fstrim (`restic-einrichten` mit Argument `thinpool-ok`).
- `mc-healthcheck.py` (Proxmox-Host) meldet per Discord, wenn `/srv/ampdata` über 85 %, der Thinpool `pve/data` über 90 % oder `/mnt/pve-backup` über 85 % liegt.
- `pve-backup` ist ein Thin-LV im Pool `pve/data`: gelöschte vzdump-Dateien gibt erst ein Trim frei. Dafür `pve-backup-trim.sh` (Timer täglich 05:30 auf dem Host, zusätzlich zum Montags-`fstrim.timer`).

## Vorgemerkt

- **Zweitziel QNAP:** sobald die QNAP wieder online ist, `restic copy` in ein zweites Repo dort (eigenes Passwort), z. B. nachts nach der Pflege.
  Bis dahin liegen Sicherung und Live-Welt auf derselben Platte – schützt vor Fehlern und Griefing, nicht vor Plattenverlust.
- `mc-sicherung-qnap.sh` (Kopie der AMP-Zips um 03:47) hat für das SMP nichts mehr zu kopieren.
