# Last-Messung VM200 (Pascal 03.11., einfachste Lösung, Grundlage für die Kapazitätsentscheidung)

Kein Plugin, kein Neustart. `mc-last.py` läuft jede Minute (`mc-last.timer`, root) und schreibt eine CSV-Zeile pro Minute nach
`/home/amp/mc-archiv/last/JJJJ-MM-TT.csv` (Berliner Zeit, Besitzer amp).

| Spalte | Quelle |
|---|---|
| `zeit` | `JJJJ-MM-TT HH:MM` |
| `spieler` | RCON `list` (SMP) |
| `tps_1m`, `tps_5m` | RCON `tps` |
| `mspt_1m`, `mspt_1m_max`, `mspt_5s` | RCON `mspt` (Mittel bzw. längster Tick der letzten Minute, Mittel der letzten 5 s), ms |
| `cpu_prozent`, `load1` | `/proc/stat` (alle 10 Kerne, Mittel seit der letzten Messung), `/proc/loadavg` |
| `ram_belegt_mb`, `ram_prozent` | `/proc/meminfo` (MemTotal − MemAvailable) |
| `up_mbit`, `down_mbit` | `/proc/net/dev` ens18, Mittel seit der letzten Messung |

Upload misst die ganze VM inklusive LAN-Verkehr (andere AMP-Spiele, QNAP-Kopien, Pascal per LAN-IP), ist also eine Obergrenze, nicht genau der Internet-Anschluss.

RCON: eine Verbindung pro Minute (127.0.0.1:25575, Passwort aus `server.properties`), im SMP-Log je Minute zwei Zeilen „RCON Client … started/shutting down“.
SMP aus → TPS/MSPT/Spieler leer, der Rest wird weiter geschrieben.

**Alarm** (#mc-status über den Webhook auf dem Proxmox-Host): `mc-last.py` schreibt `mc-netzwerk-geteilt/status/last.json` (Minuten am Stück über/unter
der Grenze), `mc-healthcheck.py` liest sie alle 2 min per SSH. MSPT (Minuten-Mittel) > 50 bzw. Upload > 30 Mbit/s fünf Minuten am Stück → Alarm,
fünf Minuten darunter → Entwarnung. Gezählt wird nur in Minuten mit Spielern (sonst stammen Upload/MSPT von NFS-Kopien, Chunky oder dem Start). Sperre: je Art ein Alarm pro Episode, frühestens 30 min nach dem letzten.

**Auswertung:** `mc-last-auswertung.py` (gestern + heute, 16–24 Uhr), `mc-last-auswertung.py 2026-11-06`, `--tage 7`, `--ganz`, `--von 18:00 --bis 23:00`.
Je Tag: Minuten, Minuten mit Spielern, max. Spieler, TPS min, MSPT p95/max, längster Tick, Upload/Download p95/max, CPU p95/max, RAM max.

**Einspielen:** `python bauen.py <ordner>` baut `last-einrichten.sh` (VM200) und `healthcheck-last.sh` (Proxmox-Host), beide als ASCII-Hülle ausführen.
**Ausbau:** `systemctl disable --now mc-last.timer`, Units und Skripte löschen; im Healthcheck `last_pruefen` übergeht eine fehlende Datei.
