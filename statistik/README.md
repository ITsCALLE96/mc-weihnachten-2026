# Statistikseite – Datendienst

Zweck: liest Paper-Logs, Spielerstatistiken und `usercache.json` eines Minecraft-Servers (nur lesend), wertet sie aus und liefert
`/api/daten`, `/api/live` (SSE), `/api/kopf/<uuid>.png` sowie die Seite aus `web/`. Node 24, keine npm-Abhängigkeiten.
Vertrag zwischen Dienst und Seite: [`DATENFORMAT.md`](DATENFORMAT.md). Ausgeblendete Spieler verlassen den Dienst nie mit Namen; sie zählen nur anonym in den Server-Summen.

Sortieren und Filtern passiert nur im Browser (`web/sortieren.js`): Spaltenkopf oder Leiste anklicken; die Auswahl steht in der Adresse hinter dem Hash (`#/listen?sort=zahl&r=auf&sp=name`).

„Diamanten erhalten“ (`web/abgeleitet.js`) rechnet die Seite selbst: aufgesammelt minus selbst weggeworfen. Der Titel Diamantenjäger, Hub und Discord zählen weiter die abgebauten Erzblöcke.

`web/schrift/Silkscreen-Bold.ttf` ist an einer Stelle geändert (OFL, ohne Reserved Font Name): Die fette 4 lief im Original zu und hat jetzt die Lücke zwischen den Strichen (`schrift.test.mjs`). Bei einem Update der Schrift erneut prüfen.

## Befehle

```sh
# Sprachdatei (de/en) aus dem lokalen Minecraft-Client erzeugen -> daten/sprache.json
node statistik/sprache.mjs            # Optionen: --jar --index --objekte --aus

# Testwelt erzeugen (10 Spieler, 18 Tage, 1 ausgeblendet) -> statistik/testwelt/ (nicht im Git)
node statistik/testdaten.mjs          # Optionen: --ziel <ordner>, --live (hängt Zeilen an latest.log an)

# Dienst lokal starten (nur 127.0.0.1:8080)
node statistik/dienst.mjs --instanz statistik/testwelt --archiv statistik/testwelt/archiv --sichtbarkeit statistik/testwelt/sichtbarkeit.json --sprache statistik/daten/sprache.json --testmodus

# Tests (unter Node 24 ohne Verzeichnisargument: Glob verwenden)
node --test "statistik/**/*.test.mjs"
```

Weitere Optionen des Dienstes: `--archiv <archivwurzel>` (mit `SEASON` und einem Ordner je Season), `--season`, `--season-name`, `--allzeit-ohne` (Standard `testlauf`), `--name`, `--port`, `--cache` (Kopfbilder), `--web`. Seasons: siehe DATENFORMAT.md.
Ohne `--testmodus` werden Skins einmal pro Tag von Mojang geholt und im `--cache`-Ordner zwischengespeichert.

## Website mit Discord-Anmeldung (seit 04.12.)

- `export.mjs` läuft auf VM200 (jede Minute), baut ein Paket aus Auswertung, Köpfen und Zugangsliste (`whitelist/discord.json`) und schickt es an den LXC. Nie gelesen: `homes.yml`, Prism, GrimAC. Ausgeblendete (`sichtbarkeit.json`, dieselbe Datei wie Hub und `#mc-bestenliste`) fehlen in allen Anzeigedaten.
- `zugang.mjs` läuft im LXC: Seite auf `127.0.0.1:8080` (davor Tailscale Funnel), Empfang auf der LAN-Adresse `:8081` (nur VM200, mit Schlüssel). Anmeldung mit Discord, nur Recht `identify`. Zugang bei jeder Anfrage geprüft; Sitzung 7 Tage; ist das Paket älter als 48 Stunden, kommt niemand rein.
- Von Hand gewhitelistete Spieler: `/opt/mc-web/daten/zusatz-zugang.json` → `{ "discord": ["<discord-id>", { "discord": "<id>", "uuid": "<uuid>" }] }`.
- Einrichten: `betrieb/einrichten-export.sh` (VM200), `betrieb/einrichten-web.sh` (LXC).
- **Was wir alle zusammen geschafft haben (04.12.):** Server-Summen mit Vergleich auf der Startseite, Texte in `lib/gesamt.mjs`.
- Vorschau samt Anmeldung am PC (ohne echtes Discord): `node statistik/vorschau-zugang.mjs` → http://localhost:8092
- **Ausreißer-Abzeichen (seit 04.12.):** Wer in einer Liste mindestens doppelt so viel wie Platz 2 hat (plus Mindestabstand), bekommt ein eigenes Abzeichen mit Spruch; dazu Schnapszahlen. Sprüche und Schwellen: `lib/ausreisser.mjs`. Die Werte rechnet der Export auf VM200, die Anzeige liegt im LXC: Änderungen brauchen beide.

## Bestenliste für Discord und Hub (seit 31.10., Generalprobe)

Entscheidung Pascal 31.10.: Die Statistik erscheint **im Discord** (eine Webhook-Nachricht in `#mc-bestenliste`, laufend bearbeitet) und **im Hub** (8 Text-Displays). Die Webseite war damals nur intern geplant. **Seit 04.12. aufgehoben:** Es gibt die Website hinter Discord-Anmeldung, siehe unten.

- `bestenliste.mjs` baut aus derselben Auswertung (Ansicht „Diese Season“, Ausgeblendete fehlen) die Listen aus `lib/anzeige.mjs`: Hub-Plätze 1–8 Dauerzocker, Weihnachtself, Abrissbirne, Monsterjäger, Weltenbummler, Pechvogel, Abenteurer, Diamantenjäger; der Discord zeigt dieselben 8 Listen. Weltenbummler zählt alle Fortbewegungsarten außer Fallen. Je Liste Top 5.
- **Live (Pascal 31.10.):** Eine Änderung im Spiel steht nach höchstens etwa 1 Minute im Hub: serverwahl schreibt alle ~20 s Live-Werte der Online-Spieler (`plugins/Serverwahl/live/<uuid>.json`, `lib/livewerte.mjs`, Format in `DATENFORMAT.md`), der Dienst wertet alle 15 s aus, der Hub prüft alle ~15 s. Discord bei Änderung, höchstens jede Minute.
- **Discord als Grafik (Pascal 31.10.):** eine Nachricht mit kurzem Text (Season, Stand, Hinweis zum Ausblenden) und darunter **8 Embeds mit je einem Bild** (eine Kachel je Liste, 4:3, 600 × 450, doppelt so groß gerendert, `lib/grafik.mjs`); bei Änderung werden die Bilder ersetzt. Warum so: Ein einzelnes hohes Bild zeigt Discord am PC nur in einer Box von etwa 550 × 350 px, damit unlesbar; Embed-Bilder erscheinen am PC etwa 400 × 300 px und am Handy fast bildschirmbreit (Namen dann ~18–21 px). Ein Querformat (4 × 2) wäre am Handy zu klein, mehrere Anhänge ohne Embed zeigt Discord als kleines Mosaik. Je Liste Top 5 mit Minecraft-Kopf (Gesicht + Hut-Ebene als Pixel), Platz 1 hervorgehoben, Werte rechtsbündig und kurz (`4:04 h`, `385,2 km`, `186.621`). Köpfe holt der Dienst selbst bei Mojang (Session-API → textures.minecraft.net, keine Drittdienste) und speichert sie einen Tag in `/opt/mc-statistik/koepfe/`; ohne Skin (Bedrock, Mojang nicht erreichbar) ein Steve-Gesicht. SVG → PNG mit `@resvg/resvg-wasm` 2.6.2 (MPL-2.0, exakt im `package-lock.json`). Schrift **Poppins** (SIL Open Font License 1.1, `daten/schrift/OFL.txt`). Vorschau aus der Testwelt samt nachgebauter Discord-Ansicht (PC und Handy): `node statistik/vorschau-grafik.mjs <ordner>`, Bilder aus echten Daten: `--probe --bilder <ordner>`.
- `--ausgabe <datei>` schreibt die Hub-Datei (Format in `DATENFORMAT.md`), `--webhook-datei` + `--zustand` bearbeiten die Discord-Nachricht (gelöscht → neu angelegt), `--probe` zeigt die Nachricht nur an.
- Probe lokal: `node statistik/bestenliste.mjs --instanz statistik/testwelt --sichtbarkeit statistik/testwelt/sichtbarkeit.json --sprache statistik/daten/sprache.json --probe`

### Betrieb auf VM200

`betrieb/einrichten.sh` (nach dem Push, holt `statistik/` von GitHub):

```powershell
Get-Content -Raw statistik/betrieb/einrichten.sh | ssh root@192.168.178.200 "ssh root@192.168.178.78 'bash -s'"
```

- Dauerhafter Dienst `mc-bestenliste` (`betrieb/compose.yml`, `node:24-alpine`, `restart: unless-stopped`, kein Port, Dateisystem nur lesend außer Hub-Ordner und `/opt/mc-statistik`): alle 15 s auswerten, Hub-Datei `/srv/ampdata/mc-netzwerk-geteilt/bestenliste/bestenliste.json` (im Hub `/AMP/geteilt/bestenliste/bestenliste.json`) nur bei Änderung neu, Discord bei Änderung und höchstens jede Minute. Log: `docker compose -p mc-bestenliste logs` (meldet nur Wechsel, z. B. Fehler/wieder ok). Der frühere Cron (`/etc/cron.d/mc-bestenliste`) wird von `einrichten.sh` entfernt. Neuer Code: `einrichten.sh` erneut ausführen (git pull, `npm ci` im Repo-Ordner, Neustart).
- **Webhook-URL ist ein Geheimnis:** nur in `/opt/mc-statistik/discord-webhook` (root, Rechte 600), nie ins Repo, nie in Logs. Links aus Discord PTB/Canary gehen auch (gesendet wird an discord.com). Ohne die Datei läuft nur die Hub-Datei; wird sie angelegt, sendet der Dienst ohne Neustart. Die ID der bearbeiteten Nachricht steht in `/opt/mc-statistik/discord-zustand.json`.
- **Daten:** SMP-Instanz und `/home/amp/mc-archiv` werden nur gelesen. Season aus `/home/amp/mc-archiv/SEASON` (Generalprobe: `testlauf`, angezeigt als „Generalprobe“ aus `testlauf/NAME`). Werte aus den Spielerdateien (Minecraft speichert alle 5 Minuten und beim Verlassen), für Online-Spieler zusätzlich die Live-Werte (je Wert der größere; Dateien älter als 90 s zählen nicht).
- **Ausblenden:** UUID in `/opt/mc-statistik/sichtbarkeit.json` unter `"ausgeblendet"`, wirkt nach spätestens 15 s. Standard: alle sichtbar. Fehlt die Datei, ist niemand sichtbar.
- **Dauerhaft behalten (07.12.):** Ausgeblendete zählen anonym in den Summen (`--altfaelle /opt/mc-statistik/altfaelle.json`; wer damals schon ausgeblendet war, erst ab dem 31.12.; fehlt die Datei, gilt die alte Regel). `anonymisieren.mjs` ersetzt ihre UUID im Archiv (Schnappschüsse samt Dateinamen, Logs, Chronik) täglich durch eine Zufalls-ID ohne gespeicherte Zuordnung. `--trocken` zeigt nur die Zahlen. Abbruch ohne Änderung, wenn die Liste oder die Altfälle nicht lesbar sind oder mehr als die Hälfte der Spieler betroffen wäre. Welt, laufende Logs und Sicherungen bleiben unberührt.
- **Ausblenden per Discord-Knopf** („Statistik: ausblenden“, Community-Bot): Export und Bestenliste holen die Liste zusätzlich vom Bot, wenn `/opt/mc-statistik/sichtbarkeit-fern.json` (600) existiert: `{ "url": "https://<dashboard>/hooks/minecraft/ausgeblendet", "schluessel": "…" }` (Schlüssel = `MC_STATISTIK_KEY` des Bots). Beide Listen gelten zusammen. Fällt der Bot aus, gilt die zuletzt geholte Liste weiter; wurde sie seit dem Start nie geholt, wird nichts neu veröffentlicht (Hub, Discord und Website behalten den alten Stand). Fehlt die Datei, gilt nur `sichtbarkeit.json`.
- **Season-Wechsel zum 27.11.:** Schritte in `server/statistik/README.md` und `server/vor-dem-start.md`. Danach zeigen Discord und Hub nur „Weihnachten 2026“, die Generalprobe bleibt im Archiv.
- **Zusatzwerte:** `server:fortschritte` (Vanilla-Fortschritte ohne Rezepte, aus `players/advancements`) und `server:spenden` (Weihnachtsinsel, `plugins/Serverwahl/mission-stand.yml` → `gesamt-spender`). Für abgeschlossene Seasons zählen Spenden nur, wenn der Schnappschuss `<datum>/mission-stand.yml` enthält.

## Besucherzählung (Pascal 05.12.)

- Nur hinter der Anmeldung (`zugang.mjs`, `lib/besuche.mjs`): je Berliner Tag und Person Anmeldungen, Seitenaufrufe (einmal Seite laden, nicht das minütliche Nachladen) und „zuletzt da“. Keine IPs, Discord-IDs oder Browserdaten.
- Gespeichert in `besuche.json` neben dem Paket, 90 Tage. Wer ausgeblendet ist (oder nie gespielt hat), zählt nur ohne Namen; wer sich später ausblendet, wird rückwirkend namenlos.
- Tab „Besucher“ und `GET /api/besuche` nur für `ADMIN_UUID` aus der Umgebung, für alle anderen 404.
- Der Datenschutzhinweis im Seitenfuß nennt die Zählung; derselbe Satz gehört in den Discord-Datenschutztext.

## Große Momente (10.12.)

Eigene Seite `#/momente` und die vier letzten auf der Startseite: eine erzählende Chronik, was seit der Eröffnung zum ersten Mal passiert ist (Wither besiegt, Netheritrüstung usw.). Auswahl und Sätze: `lib/zuerst.mjs`.

- **Entscheidung Pascal 10.12.:** keine Rangliste, keine Zählung je Spieler, damit kein Wettrennen entsteht. Neues erscheint ohne Verzögerung. Offenes nur klein am Ende („Was noch keiner geschafft hat“), ohne Druck und ohne abwertende Sprüche.
- Rückwirkend und sekundengenau aus den Zeitstempeln der Fortschrittsdateien; bei Mobs zählt das einzelne Kriterium von „Monster gejagt“. Die Eröffnung kommt aus `chronik.json`; fehlt sie, bleibt die Seite leer.
- Der Warden hat keinen Fortschritt: nur tagesgenau aus den Nacht-Sicherungen. Andere reine Zähler haben kein Datum und gehören nicht in die Liste.
- Ausgeblendete fehlen wie überall, der nächste Sichtbare rückt nach.
- Rechnet der Export auf VM200, die Anzeige liegt im LXC: Änderungen brauchen beide.

## Verlaufs-Dashboard (10.12.)

Ganz oben auf der Startseite: großer Graph mit einer Linie je Spieler (Tage seit der Eröffnung), darunter ein Zeitstrahl mit ersten Malen, Erfolgen und Spenden. Filter für Spieler, Werte, Ereignisarten und Zeitraum; kleine Graphen wählen den großen Wert; Tabelle zum Aufklappen.

- Werte: die großen Acht, jeweils Stand am Ende des Tages. Quelle sind die Nacht-Sicherungen (Sicherung vom Tag D = Ende D-1), heute der aktuelle Stand. Es wird nichts zusätzlich gespeichert: die Sicherung jeder Nacht ist der Tageswert. Fehlt eine, bleibt eine Lücke.
- Nur Tage, keine Uhrzeiten, keine Koordinaten; Ausgeblendete fehlen ganz.
- **Sichtbarkeit:** `/api/daten` schickt `verlauf` nur an `ADMIN_UUID` (dort mit Hinweis „Vorschau“). Alle Angemeldeten sehen ihn erst mit `VERLAUF_OEFFENTLICH=1` in `/opt/mc-web/web.env` und neu erzeugtem Web-Container.
- Code: `lib/verlauf.mjs` (Daten), `web/verlauf.js` (Filter/Achse/Farben, getestet), `web/verlauf-ansicht.js` (Zeichnen).

## Teams (10.12.)

Reiter „Teams“: je Clan/Team eine Karte mit Kürzel in Teamfarbe, Name, Leitung, Mods, Mitgliedern, gemeinsamen Summen (Spielzeit, Mobs, Blöcke, Spenden, Erfolge) und den Chronik-Momenten der Mitglieder. Nach Gründung sortiert, kein Ranking.

- Quelle: der LuckPerms-Speicher (`--clans`, im Export nur lesend eingebunden), nicht die HTTP-API (die ist an LXC 202 gebunden). Einladungen und Discord-IDs werden nicht übernommen; zwei Konten einer Person erscheinen einmal.
- Ausgeblendete: nur „+1 Mitglied“, Zahlen anonym in der Summe (wie überall: wer schon vor der Regel ausgeblendet war, erst ab 31.12.). Besteht ein Team nur aus Ausgeblendeten, gibt es keine Summen.
- **Sichtbarkeit** wie beim Verlauf: nur `ADMIN_UUID`, bis `TEAMS_OEFFENTLICH=1` in `web.env` steht.
- Code: `lib/teams.mjs`, `web/teams.js`, Ansicht in `web/app.js`.

## Admin-Bereich (10.12.)

Seite `#/admin`, nur für das Konto aus `ADMIN_UUID`. Es gibt keinen Schalter zum Freigeben.

- Der Export legt die Daten getrennt nach `paket.admin`; der Anmeldedienst liefert sie nur unter `/api/admin` an das Admin-Konto (alle anderen: 404, ohne Anmeldung 401).
- Server-Leistung aus der Minuten-Messung (`mc-archiv/last/*.csv`), je Stunde: meiste Spieler, schlechteste TPS, mittleres MSPT und RAM. Neustarts und neue Versionen aus der GrimAC-Datenbank.
- Anti-Cheat: letzte 14 Tage je Spieler und Prüfung. Gelesen wird eine Kopie der Datenbank (alle 10 Minuten). Ausgeblendete nur ohne Namen.
- Welt-Sicherungen: nur die Zeitstempel der restic-Stände und der letzte Rückspiel-Test. Die Proxmox-Sicherungen fehlen bewusst (bräuchten einen Proxmox-Zugang auf dem Minecraft-Server).
- Learnings: `admin/learnings.md`. **Das Repo ist öffentlich**, also keine Namen, Adressen oder Sicherheitsdetails.

## Event-Chronik (07.12.)

`chronik.mjs` schreibt Phasen, Missionsstufen (mit Gesamtzahl der Spenden) und „Erste“ ab der Eröffnung dauerhaft nach `<archiv>/<season>/chronik.json` (nur auf dem Server, enthält Namen und UUIDs). Läuft nachts nach dem Schnappschuss. Was einmal drinsteht, wird nicht mehr geändert.

## Achievements-Reiter (19.12.)

Reiter „Achievements“ (Menü „Spieler & Teams“): je Spieler, was bei den Vanilla-Fortschritten noch fehlt. Teilfortschritte (Biome, Mobs, Tiere züchten, Ausgewogene Ernährung, Katzen, Wölfe, Frösche, Nether-Biome, Rüstungsmuster, Scherben) mit „Fehlt noch“ und „Schon geschafft“, dazu alle ganz offenen Fortschritte nach Kategorie; Filter (fehlt/alles/geschafft) und Suche.

- **Soll-Liste:** `daten/advancements.json` (Fortschritt → Gruppen von Kriterien, aus dem Server-Jar 26.3, ohne Rezepte). Bei einer neuen Minecraft-Version aus dem inneren Jar (`META-INF/versions/*/server-*.jar`, `data/minecraft/advancement/**.json`) neu erzeugen. Deutsche Namen: Biome und Varianten in `lib/achievements.mjs`, Mobs/Essen/Titel aus `daten/sprache.json`.
- **Ist-Stand:** `players/advancements/<uuid>.json`, vom Export gerechnet (`paket.achievements`, nur Sichtbare, nie Ausgeblendete). Die Daten hinken, bis der Server speichert (bis ca. 5 Minuten); die Seite sagt das.
- **Sichtbarkeit:** `/api/achievements` liefert jedem nur die eigenen Daten; mit `ACHIEVEMENTS_ALLE=1` in `/opt/mc-web/web.env` (Web-Container neu erzeugen) sieht jeder alle, die Verwaltung (`ADMIN_UUID`) immer alle. Gefiltert im Anmeldedienst, nicht im Browser.
- Datapack-Fortschritte (Leitfaden) sind nicht enthalten.
- Rechnet der Export auf VM200, die Anzeige liegt im LXC: Änderungen brauchen beide.
