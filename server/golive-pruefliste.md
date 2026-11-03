# Go-Live-Prüfliste Server (Pascal 03.11.)

Ziel: Nach Welt-Reset und Vorgenerieren läuft alles wie in der Generalprobe. Anlass: Die DimensionControl-`data.yml` überlebte den Reset,
Nether und End standen unbemerkt offen. Reihenfolge am Go-Live: Reset → Vorgenerieren → **Prüfung** → Startstand → Eröffnung.

## 1. Automatisch (ein Befehl, nur lesend)

Auf VM200 als root: `mc-golive-pruefen.sh vor-start` (vor der Eröffnung) bzw. `mc-golive-pruefen.sh live` (danach).
Quelle `server/vm200/golive-pruefen.sh`, eingespielt mit dem restic-Nachtrag. Ausgabe je Punkt OK/FEHLER/WARN, am Ende die Summe. Erwartet: 0 FEHLER.

Geprüft werden: Ports (Proxy/Hub/SMP, Geyser UDP 19132, Voice UDP 24454) · Nether/End zu, Termine-Liste `liste`, Termine-Merker leer,
Eröffnungs-Merker · serverwahl in Hub und SMP gleich und fehlerfrei geladen, TPS-Wächter, Letzter Server (3 s), Tode-Tab, Bestenliste,
Clans, Winter-Generierung, TPS-Status frisch, Neustart-Ansage aus · LuckPerms Bind-Mount, watch-files, sync-minutes, Präfix-Stack, Track,
Admin-Präfix · Whitelist-API (Adresse, nur Bot-Host, keine Test-Einträge) · LSS (Generierung aus, 0,5/2 MiB/s, Radius 256/64/128) ·
Grim = Standard, Gruppe Leise, kein `grim.exempt` in default · Paper `update-equipment-on-player-actions: false`, Anti-Xray `lava-obscures` ·
Spielregeln per RCON (Schnee 2 Lagen, Schlafen 50 %) · Datapacks (aus `level.dat`) · Ziel `tode` · DiscordSRV und Voice Chat geladen, Token
geschützt · Geyser geladen · restic-Timer, letzter Stand < 90 min, Startstand (`live`), Wiederherstellungs-Probe < 8 Tage · AMP-SMP-Sicherung aus ·
täglicher Neustart aus · Platte < 85 %. Healthcheck (Proxmox-Host): `tail -3 /var/log/mc-healthcheck.log` – Zeilen ok/tps/speicher ohne Fehler.

**Nach einem Welt-Reset vorher nötig:** `generalprobe-zurueck.py --ausfuehren` (schließt Nether/End, Dezember-Termine), nach dem ersten Start
`anti-xray-setzen.py` (die Nether-`paper-world.yml` entsteht mit der neuen Welt neu).

## 2. Von Hand im Spiel (Pascal, ohne OP-Rechte testen, wo es um Sperren geht)

| Test | Erwartet |
|---|---|
| Einloggen, `/hub`, ausloggen, wieder einloggen | landet im Hub; nach Logout im SMP und erneutem Login: SMP |
| Tab-Liste | „[ADMIN] [CLAN] Name“ mit weißem Namen, Tode-Zahl dahinter |
| Chat im SMP | erscheint in #mc-chat mit Kopf; Nachricht aus #mc-chat erscheint im Spiel |
| Netherportal anzünden und betreten (ohne OP) | gesperrt-Meldung, kein Nether |
| `/bestenliste`, `/bestenliste dauerzocker` | Top 3 je Kategorie bzw. Top 10 + eigener Platz, „Stand vor …“ |
| `/tpsanzeige` (OP) | Bossbar mit TPS/MSPT/Spielern, nochmal = aus |
| Clan über das Discord-Panel gründen, Zweitkonto einladen, austreten | Kürzel bei beiden in Tab/Chat/Kopf, nach Austritt weg |
| Voice Chat (Taste V) | Verbindung grün, andere hörbar |
| Bedrock (Handy/Tablet) verbinden | kommt in den Hub |
| Speer-Trick (Essen, schlagen, im Schwung auf den Speer) | Dash wie im Singleplayer |
| Schneefall abwarten oder `/weather thunder` (OP) | höchstens 2 Schneelagen |
| Questbuch/Leitfaden öffnen | Phase 0/1 wie vorgesehen |

## 3. Danach

`mc-restic-startstand.sh` (Tag `start-27-11`, wird nie gelöscht), dann auf dem Proxmox-Host die vzdump von VM200 (Befehl gibt das Skript aus,
nur lokal `backup-lvm`, geschützt). Dann Eröffnung.
