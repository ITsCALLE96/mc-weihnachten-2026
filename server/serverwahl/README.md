# Serverwahl (eigenes Paper-Plugin, seit 24.10.)

Server-Wahl im Hub: Rechtsklick auf eine der 5 Crate-Kisten öffnet ein Kisten-Menü, Klick auf einen Server schickt den Spieler über Velocity dorthin.
Auf dem SMP stellt dasselbe Plugin `/hub` (Alias `/lobby`) bereit. `/server <name>` bringt Velocity selbst mit.

## Warum eigenes Plugin statt DeluxeMenus

- DeluxeMenus kann ein Menü nicht beim Klick auf einen Block öffnen. Dafür bräuchte es ein zweites Plugin (oder Befehlsblöcke mit Druckplatten), und die Kisten ließen sich trotzdem öffnen.
- DeluxeMenus ist für 26.3 nicht als kompatibel markiert und hängt für vieles an PlaceholderAPI.
- Der nötige Umfang ist klein (eine Java-Datei): Kistenposition → Kategorie → Menü → BungeeCord-Nachricht „Connect“. Weniger Teile, die bei einem Update brechen.
- Rückfallweg, falls das Plugin Ärger macht: DeluxeMenus + Befehl `/server smp` über ein Schild.

## Weitere Aufgaben auf dem SMP (seit 26.10., Pascals Test)

- **Portale gesperrt, solange die Dimension zu ist** (`portale-sperren: true`): Ein Netherportal lässt sich nicht anzünden (`PortalCreateEvent`, Grund `FIRE`),
  in Endportalrahmen lassen sich keine Enderaugen einsetzen (kein halber Rahmen, kein verlorenes Auge). Meldung in der Aktionsleiste
  (`text-nether-zu`, `text-end-zu`). Der Zustand kommt aus `plugins/DimensionControl/data.yml` (`closed-dimensions`), `nether open`/`end open` bleiben der einzige Schalter.
  Ops (Recht `dimensioncontrol.bypass.nether`/`.end`) dürfen trotzdem
- **Eröffnungsbefehle** (`eroeffnung.befehle`): Sobald der Merker auftaucht, führt das SMP sie einmal in der Konsole aus (Phase 1 nur bei Phase 0, `time set 0`, `weather clear`),
  damit der Server nicht nachts öffnet. Erledigt-Merker `plugins/Serverwahl/eroeffnet.txt` verhindert eine Wiederholung nach einem Neustart.
  Verschwindet der Merker wieder (Probe, `serverwahl schliessen`), löscht das SMP `eroeffnet.txt`, die nächste Eröffnung läuft dann erneut

## Spark-Insel auf dem SMP (Pascal 27.10.)

**Ender-Kiste statt Portal:** Nach Pascals Insel-Test öffnet eine Ender-Kiste am Spawn das Menü wie im Hub (`kisten:` und Kategorie `spawn` in
`../plugin-konfig/smp/`). Menü: nur der Hub (Pascal 27.10.). Für andere Fälle gibt es `hier: true` (Eintrag angezeigt, nicht anklickbar). Die echte Ender-Kiste geht nicht auf.
Position −1/156/47 (Podestmitte, Spawn & Welt).

**Spawn-Elytra** (`SpawnElytra.java`, ersetzt das frühere Plugin „Spawn Elytra“): In den Zonen unter `spawn-elytra` (Kreise und Kasten, Werte in `../plugin-konfig/smp/`) wird bereit, wer dort auf dem Boden stand; springt er von der Insel, startet im freien Fall automatisch ein Gleitflug ohne Item (ab `fall-ab: 2.5` Blöcken Fallhöhe, wenn `boden-frei: 4` Blöcke darunter Luft sind; Pascal 28.10., vorher Doppelsprung), Springen im Flug oder `[F]` (Hand tauschen, nur Java) gibt einmal Schub wie eine Feuerwerksrakete Stufe 3 (`schub-ticks: 45`, Pascal 27.10.). Bedrock (Floodgate) kann so nicht gleiten und schwebt mit sanftem Fall bis zur Landung (07.12.), die Quest „Abflug!“ vergibt das Plugin. Nach der Landung oder im Wasser ist sie weg,
kein Fallschaden in dem Flug. Nur Überleben/Abenteuer. Pascals Test 27.10.: Gleitflug läuft, GrimAC meldet nichts.

**Portale** (`portale:`, begehbare Quader → Velocity, echte Portalblöcke darin teleportieren nicht) bleiben im Plugin, auf dem SMP derzeit leer.

## Xaero-Welt-ID (27.10.)

Hinter Velocity haben Hub und SMP für Xaero dieselbe Adresse und dieselbe Dimension, Xaero hielt sie für eine Welt (im Hub die SMP-Karte).
`xaero-welt-id` schickt beim Anmelden der Xaero-Kanäle (`xaeroworldmap:main`, `xaerominimap:main`, auch nach jedem Wechsel), beim Beitritt und nach jedem Weltwechsel (Portal, Teleport, Respawn) Paket 0 mit dieser Zahl
(Format aus Xaero's World Map 1.47.1 / Minimap 26.6.1 gelesen: `LevelMapProperties`, ein `int`). Xaero legt dann pro ID eigene Karten an. Der Client merkt sich die ID je Welt-Objekt und vergisst sie beim Dimensionswechsel (05.12.: Karte nach dem Nether „weg“).
**Im Nether nie**, auch nicht beim Beitritt: Die Nether-Karten liegen bei den Spielern ohne ID, mit ID wären sie scheinbar leer. Code: `XaeroWeltId.java`.
Hub 26120101, SMP 26120501. **Nie ändern:** Eine neue ID heißt für jeden Bestandsspieler eine leere Karte, und LSS schickt schon gelieferte LOD-Daten nicht erneut, die Karte füllt sich dann nur durch Herumlaufen (Pascal 27.10.). Nach einem Wechsel bräuchte jeder Spieler einen Reset seines LSS-Client-Caches. Bereits vermischte Karten liegen im Client unter `xaero/*/Multiplayer_localhost`
(bzw. der echten Adresse) und können einmal gelöscht werden. **Offen:** Client-Test.

## Stille Mod-Übersicht (Pascal 06.12.)

Nur zur Information, damit wir erkennen, was für Mods außerhalb unseres Packs genutzt werden (Regeln bleiben unverändert, kein Kick, keine Sperre, keine Meldung an Spieler). Klasse `ModKanaele.java`, Schalter `mod-kanaele` (Standard an).

- Der Fabric-Client meldet beim Beitritt alle Kanäle an, die seine Mods empfangen können (`minecraft:register`), dazu kommt der Client-Brand. Fünf Sekunden nach dem Beitritt wird eine Zeile in `plugins/Serverwahl/mod-kanaele.log` geschrieben: Zeit, Name, UUID, Brand, erkannte Mods, unbekannte Kanäle, alle Kanäle. Kommen beim Verlassen weitere Kanäle dazu, folgt ein Nachtrag.
- `plugins/Serverwahl/mod-uebersicht.txt` fasst das je Spieler zusammen (letzter Eintrag): erst die mit erkennbaren Mods außerhalb des Packs, dann die ohne Auffälligkeit.
- Einordnung nach Namensraum (`ModKanaele.BEKANNT`): zum Beispiel `servux` → Litematica / MiniHUD / Tweakeroo (Servux), `syncmatica`, `wdl`. Namensräume unseres Packs und von Minecraft, Fabric und Proxy (`ModKanaele.PACK`) zählen nicht, alles andere steht unter „unbekannt“.
- Belegt ist `servux:litematics`: Litematica 0.29.1 für 26.3 meldet diesen Empfänger bei jedem Beitritt auf einem fremden Server an, auch ohne Servux auf dem Server (Konstanten `servux`/`litematics` in `ServuxLitematicaHandler`, Quelle `sakura-ryoko/litematica`, `EntityDataManager.onWorldPre`). Für die übrigen Namensräume ist die Zuordnung nur nach Namen.
- Datenschutz: nur Kanalnamen und Brand zum Spielernamen und zur UUID, keine IP. Die Dateien bleiben im Plugin-Ordner auf dem Server, die Statistik-Seite liest sie nicht.
- Aufbewahrung 30 Tage: Beim Start und bei jedem Eintrag fallen Zeilen älteren Datums aus dem Log, und damit auch Spieler, die so lange nicht da waren, aus der Übersicht.
- Hub und SMP führen je eigene Dateien.

## Winterkalender (27.10.)

`kalender:` setzt jede Minute `#tag insel_kalender` auf den Kalendertag (Zeitzone Europe/Berlin): vor `erster-tag` 0, dann 1–24, ab Tag 24 bis Silvester 24, im Januar 0.
`erster-tag` (30.10.): `"MM-TT"` jedes Jahr (Standard `12-01`) oder `"JJJJ-MM-TT"` einmalig; Generalprobe November auf VM200: `"2026-11-01"`, vor dem 27.11. zurück auf `12-01`.
Die Türchen-Logik liegt im Datapack `insel` (Spawn & Welt). Aus dem Datum statt `naechster_tag`-Zähler, deshalb kein AMP-Zeitplan und keine verpassten Tage.
`fester-tag: <n>` zum Testen. `kalender.klick`: Rechtsklicks auf die Türchen (Interaction-Entities) fängt serverwahl vor WorldGuard ab und ruft `insel:kalender/tuer_<n>` als der Spieler auf (WorldGuard sperrte sie in der Spawn-Region mit Meldung, Pascals Test 27.10.). Ein Zielobjektiv, das (noch) nicht existiert, wird übersprungen. Das Log schreibt „Winterkalender: #tag insel_kalender = N“ nur, wenn sich der Wert ändert; das Scoreboard bleibt in der Welt gespeichert, nach einem Neustart mit gleichem Tag fehlt die Zeile also (kein Fehler).

## Nicknames und Clan-Tags (28.10.)

Nur mit LuckPerms (`softdepend`). `/nick <name>`, `/nick reset`, für Moderation `/nick reset <spieler>` (`serverwahl.nick.andere`). Gespeichert als LuckPerms-Meta `nick`,
damit Hub und SMP denselben Stand haben (gemeinsamer LuckPerms-Ordner). Regeln: 3–16 Zeichen, Buchstaben/Ziffern/`_`/`-`, keine Codes, Sperrliste,
nicht ähnlich zum Namen eines anderen bekannten Spielers oder zum Nick eines anderen (Grundform: klein, `0→o 1/l→i 3→e 4→a 5→s 7→t`).
Clan-Tag = LuckPerms-Präfix (Gruppe `clan-<name>`, `&`-Codes oder MiniMessage). Chat `[Tag] Nick: …`, Tab `[Tag] Nick EchterName`,
über dem Kopf `[Tag] EchterName` per Scoreboard-Team `sw_<hash>` (fremde Teams bleiben unberührt). Plan und Test: `../namen-clans-grief.md`.
Bauen mit LuckPerms: `LUCKPERMS_JAR=<pfad zum LuckPerms-Bukkit-Jar> CP_TRENNER=';' bash build.sh …` (ohne die Variable fehlt die API und der Bau bricht ab).

## Prüfwerkzeug (28.10.)

Nur mit Prism (`softdepend`). Holzspitzhacke in der Haupthand + `prism.lookup`: Linksklick = Verlauf des Blocks, Rechtsklick = Kiste bzw. Stelle davor,
Schleichen = normal abbauen. Abfrage über `PrismPaperApi.lookup` (Services-Manager), Ausgabe auf Deutsch, der Klick wird abgebrochen. Config `pruefwerkzeug:`.
Bauen mit `PRISM_JAR`, `WORLDGUARD_JAR`, `WORLDEDIT_JAR` (Pfade zu den Plugin-Jars, nur zum Übersetzen) und `LUCKPERMS_JAR`.

## Täglich (28.10.)

`taeglich:` führt einmal am Tag ab `uhrzeit` (Fenster 1 h) Konsolenbefehle aus (zurzeit keine; den Purge macht Prism selbst). Merker `plugins/Serverwahl/taeglich.txt`.

## Neujahrsfeuerwerk (28.10.)

`neujahr:` (Hub + SMP): zum `zeitpunkt` (echte Uhr, Standard 01.01.2027 00:00 Europe/Berlin) Countdown 10…1 als Titel, dann Titel „Frohes neues Jahr 2027!“
und `dauer-sekunden` lang Feuerwerk um alle online Spieler (nicht im Nether). `nacht-vorher-sekunden` vorher Nacht (`time 18000`) und klares Wetter,
danach normaler Tageszyklus. Gegen Lag teilen sich Spieler innerhalb `gruppen-radius` die Raketen: je `runde-ticks` je Gruppe `raketen-je-runde`
(Standard 2 je 1,5 s ≈ 160 Raketen je Gruppe in 2 min), Abstand `abstand-min`…`abstand-max` Blöcke, bunt und zufällig. Raketen machen keinen Schaden.
Am Himmel steht „Frohes neues Jahr 2027!“ bzw. „Happy New Year 2027!“ (Client-Sprache): je Spieler ein großes, leuchtendes Text-Display
`himmel-abstand` Blöcke vor ihm und `himmel-hoehe` über ihm, nur für ihn sichtbar, nicht gespeichert (Neustart räumt es weg). Die Nacht kommt als
Zeitraffer über `nacht-uebergang-sekunden` (Test 28.10.: der harte Sprung brachte Dorfbewohner kurz durcheinander). Merker `plugins/Serverwahl/neujahr.txt`: nach einem Neustart im Fenster läuft nur der Rest. Test: `/serverwahl feuerwerk test [sekunden]`, `… stopp`, `… status`.

## Termine (28.10.)

`termine:` ersetzt die AMP-Aufgaben für Phasen: je Termin `name`, `zeitpunkt` (echte Uhr, `zeitzone`), `ankuendigen` (Minuten vorher, Chat),
`countdown` (letzte Sekunden als Titel), `text` (MiniMessage), `befehle` (Konsole), `nachholen` (Standard an: war der Server zum Zeitpunkt aus,
läuft der Termin beim nächsten Start). Jeder Termin läuft einmal, Merker `plugins/Serverwahl/termine.txt`. SMP: Nether 05.12., End 12.12.,
Phase 3 15.12. (Vorschlag); Hub: Start-Ankündigung 27.11. und Rückfall-Eröffnung 10 min später. `/serverwahl termin liste | test <name> [sek] |
zuruecksetzen <name>` (Test führt die Befehle wirklich aus).
`termine.aktive-liste` (30.10.) wählt, welche Liste gilt (Standard `liste`). Generalprobe November: `liste-november` mit eigenen Namen (`nether-probe` 06.11., `phase3-probe` 10.11.,
`end-probe` 13.11., je 18:00), damit `termine.txt` die Dezember-Termine nicht als erledigt führt. Zurückstellen = Zeile auf `liste` bzw. entfernen, kein Code.

**Öffnung zur Laufzeit, ohne Neustart:** `nether open`/`end open` sind DimensionControl-Konsolenbefehle, die den Zustand sofort umstellen und in
`plugins/DimensionControl/data.yml` schreiben. Die Portal-Sperre von serverwahl hält nichts zwischen: Sie liest `data.yml` bei jedem Anzündversuch
bzw. Enderauge neu (`dimensionZu`), fällt also mit dem nächsten Versuch. `function leitfaden:phase/setzen_2|4` läuft im selben Tick als Konsolenbefehl.

**Event beim Öffnen (Pascal 28.10., `DimensionsEvent.java`):** Am Termin `event: nether|end`, Einstellungen unter `termin-event:`
(`vorlauf` 75 s, `nachlauf` 12 s, `dezent`, `blitze`, `rand`, `nacht`, Titel- und Bossbar-Texte). Nur für Spieler in der Oberwelt und nur als Anzeige:
- Nacht als Zeitraffer und Regen über Spieler-eigene Werte (`setPlayerTime`/`setPlayerWeather`), Welt-Zeit und -Wetter bleiben unberührt
- roter Bildschirmrand über eine nur für den Spieler gesetzte Weltgrenze mit großer Warn-Distanz (wirkt nur auf die Anzeige; braucht die Vignette im Client)
- Blitze nur als Effekt (`strikeLightningEffect`: kein Schaden, kein Feuer), um die Spieler verteilt, von alle 4 s auf alle 0,5 s dichter; beim End mit lila/blauen Staubsäulen
- Partikel nur an den jeweiligen Spieler geschickt (Nether: Lava-Tropfen, Flammen, Asche; End: Portal, Reverse-Portal, Endstab), Klänge, Bossbar rot bzw. lila, beim End kurze Dunkelheits-Pulse
- bei 0: Knall und Titel; danach Zeitraffer zurück zur Welt-Zeit, Wetter, Grenze und Bossbar zurückgesetzt. Wer in Nether/End wechselt, bekommt sofort seinen Normalstand
- Hub: dieselben Zeitpunkte ohne Befehle, `dezent: true` (weniger Partikel, seltene, weite Blitze, keine Dunkelheit, leiser)
- `/serverwahl termin test nether|end [sek]` spielt das Event mit (bei weniger Sekunden als `vorlauf` entsprechend kürzer), `/serverwahl termin event [stopp]` zeigt bzw. bricht ab

## Tode in der Tab-Liste (01.11.)

`tode-in-tab: true` (nur SMP): legt beim Start/Reload im Haupt-Scoreboard das Vanilla-Ziel `tode` (deathCount, Anzeige „Tode“) an, falls es fehlt, und setzt es in den Anzeige-Slot Liste. Vorhandene Stände bleiben; wer beim Beitritt noch keinen Stand hat, bekommt seine Tode aus der Vanilla-Statistik (Nachtrag per Konsole ging für Offline-Spieler nicht, „for 0 entities“). Nach einem Welt-Reset ist es dadurch von selbst wieder da. Die Tab-Namen aus `Namen` (Teams im Haupt-Scoreboard, `playerListName`) vertragen sich damit. `insel_tod` (deathCount, Datapack) ist ein anderes Ziel und bleibt unberührt.

## /bestenliste (01.11.)

**Teleport (Pascal 30.11.):** `/sethome`, `/home`, `/spawn` (Permission `serverwahl.teleport`, Standard für alle), nur mit `teleport.aktiv` (SMP). Ein Home je Spieler, 5 s stillstehen, Abbruch bei Bewegung oder Schaden, Abklingzeit home 10 min, spawn 30 min, sethome 30 min (beginnt erst nach Erfolg), nicht näher als 150 Blöcke am Weltspawn setzbar, `/sethome` nur in der Oberwelt, `/home` und `/spawn` aus jeder Dimension (seit 10.12.), die Ziele liegen immer in der Oberwelt, vor dem Teleport wird der Zielort geprüft. Daten: `plugins/Serverwahl/homes.yml` (ist sie unlesbar, wird nichts überschrieben). Test: `TeleportRegelnTest`.

`/bestenliste` (Alias `/top`, Permission `serverwahl.bestenliste`, Standard für alle) im Hub und im SMP: liest die Bestenlisten-Datei der Statistik (`/AMP/geteilt/bestenliste/bestenliste.json`, dieselbe wie die Hub-Figuren), rechnet nichts selbst. Ohne Argument je Kategorie die Top 3 in einer Zeile (Hover: Untertitel und Werte, Klick: ganze Liste), `/bestenliste <kategorie>` (id oder deutscher Titel, Tab-Vervollständigung) die Top 10 und der eigene Platz, auch außerhalb der Top 10, sofern die Datei ihn enthält. Dazu „Stand vor X Min.“. Abklingzeit 3 s je Spieler (Ops ausgenommen). Config optional `bestenliste-befehl: {aktiv, datei, abklingzeit-sekunden}`. Test: `BestenlisteBefehlTest`.

## TPS in der Tab-Liste (12.11.)

Im `tab-liste`-Kopf/-Fuß gelten die Platzhalter `<tps>` (1 min, höchstens 20.0), `<mspt>` und `<server>` (Config `tab-liste.servername`, sonst `tps.name`). TPS ist grün ab 19,5, gelb ab 18, sonst rot; MSPT grün unter 35, gelb unter 50, sonst rot. Enthält Kopf oder Fuß einen Platzhalter, rendert ein Timer ihn alle `aktualisierung-sekunden` (Standard 5) neu und schickt ihn allen Spielern (Hauptthread, `Bukkit.getTPS()` ist billig); ohne Platzhalter bleibt der feste Text. Die Zahlen gelten je Server. Beispiel Fußzeile: `<gray>TPS <tps> <dark_gray>· <gray><mspt> ms`. Test: `TabAnzeigeTest`. Einspielen auf VM200: `../vm200/tab-tps-einspielen.sh`.

## TPS-Überwachung (01.11.)

`tps`: `/tpsanzeige` schaltet für Admins (Permission `serverwahl.tps`, Standard OP) eine Bossbar mit TPS (1 min), MSPT und Spielerzahl an oder aus, jede Sekunde aktualisiert, Farbe grün ab 19,5 / gelb ab 18 / sonst rot; aus der Konsole einmal als Text. Alle 20 s schreibt das Plugin `/AMP/geteilt/status/tps-<name>.json` (liest `../vm200/mc-healthcheck.py` für den TPS-Alarm: zweimal unter 18 → Discord, ab 19 Entwarnung) und eine Zeile nach `plugins/Serverwahl/tps/JJJJ-MM-TT.csv` (`zeit;tps1m;mspt;spieler`, Berliner Zeit, 30 Tage). Test: `TpsWaechterTest`.

## Neustart bei Bedarf (01.11., Option – aus)

Seit 01.11. gibt es keinen täglichen Neustart mehr (Pascal 01.11.). Live sind keine geplanten Neustarts vorgesehen, deshalb ist das Modul in beiden Configs aus (`aktiv: false`) und der Cron `mc-neustart-bedarf.sh` nicht eingerichtet; Neustarts in der Testphase kündigt die Leitung von Hand in der AMP-Konsole an. Eingeschaltet: `serverwahl neustart in <minuten>` in der Hub- oder SMP-Konsole plant einen Neustart genau dieser Instanz (auf die volle Minute aufgerundet) und schreibt ihn als Merker nach `/AMP/geteilt/neustart/<instanz>`. Das Plugin kündigt sofort und dann 60/30/10/5/1 Minuten vorher im Chat an, die letzten 10 s als Titel-Countdown, im SMP zusätzlich in #mc-chat bei 60/10/1 Minuten (`discord bcast`). Den Neustart macht der Cron `../vm200/mc-neustart-bedarf.sh` (jede Minute, Merker fällig → Instanz stoppen und starten). `serverwahl neustart abbrechen` löscht den Merker, `serverwahl neustart test 70 [discord]` spielt nur die Ansage durch. Status: `serverwahl neustart`. Test: `NeustartAnsageTest`.

## Dorf-Rabatt (28.10.)

`dorf-rabatt:` an den `tage`n (Standard 24.–26.12.) kosten alle Angebote von Dorfbewohnern `prozent` weniger, zusätzlich zu Vanilla-Rabatten.
Über den Sonderpreis beim Öffnen des Handelsfensters (Vanilla setzt ihn beim Schließen zurück) → nichts bleibt gespeichert, kein Neustart nötig.
`/serverwahl rabatt an | aus | auto`.

## Discord-Whitelist (28.10.)

`discord-whitelist:` Einträge aus der gemeinsamen Datei dürfen trotz Vanilla-Whitelist herein, Entfernte werden gekickt. Nur der Hub hat den Endpunkt
für den Community-Bot (`api:`, nur LAN, IP-Sperre + Schlüssel). Spezifikation und Schnittstelle: `../discord-whitelist.md`. `/serverwahl whitelist`.

## Weihnachtsinsel-Mission (28.10.)

`mission:` (nur SMP) liest `plugins/Serverwahl/mission.json` (= `spawn/mission.json` von Spawn & Welt, kopiert von `plugin-konfig/einspielen.sh`):
Kiste, Tafel-Tag, Stufen mit Wünschen (Material-ID oder Item-Tag `#…`), Bau-Funktion und Trank. Ab dem Starttag läuft Stufe 1; Ziel je Wunsch =
Grundmenge × Spieler, die in den letzten `aktive-tage` Tagen da waren, beim Stufenstart festgezurrt. Gespendet wird über den Slot „Weihnachtsinsel“ im Ender-Kisten-Menü (`kategorien.spawn.mission-slot`, Pascal 28.10.;
eine Spendenkiste nur, wenn `mission.json` eine `kiste` nennt). Der Slot zeigt Stufe, Fortschritt und offene Tränke, Klick öffnet
ein Spendenfenster, Rechtsklick holt offene Tränke ab; beim Schließen nimmt serverwahl nur Gewünschtes bis zum Ziel an, der Rest geht zurück (sonst vor die Füße). Der Bau wächst mit: je 10 % Fortschritt der Stufe (über alle Wünsche) ruft serverwahl `stufe_N_teil_K` (K = 1…`teile`) auf, erledigte Abschnitte
stehen im Stand (nach Neustart wird nachgeholt, nichts doppelt). Stufe voll → Abschluss `stufe_N`,
sofort nächste Stufe (Pascal: keine Datumsbindung), nach der letzten nach 20 s die Feier. Jeder Spieler bekommt je geschaffter Stufe `traenke-je-stufe`
Tränke (auch Spätere; beim Login, bei vollem Inventar per Kiste oder `/event abholen`). Tafel: text_display mit dem Tag, Text jede Minute (Stufe,
Fortschritt je Wunsch, Top 3 der Stufe, Top 5 gesamt, Nicks). Stand `plugins/Serverwahl/mission-stand.yml`, nach jeder Spende gespeichert.
Admin: `/serverwahl mission status | stufe <n> | ziel <wunsch> <menge> | weiter | neu-laden | vorbereiten`.

**Test (Testnetz):** `function weihnachtsinsel:vorbereiten` bzw. `/serverwahl mission vorbereiten` → `/serverwahl mission stufe 1` → Kiste anklicken, passende und unpassende
Sachen hineinlegen, schließen (Rest zurück, Tafel zählt) → `ziel minecraft:dirt 1` o. ä. zum schnellen Füllen → Bau läuft, Stufe 2 startet, 3 Tränke im Inventar;
volles Inventar → Hinweis, Kiste anklicken liefert nach; zweites Konto loggt später ein → bekommt alle Tränke.

## Konfiguration

`plugins/Serverwahl/config.yml`, die Dateien dafür liegen in `../plugin-konfig/hub/` und `../plugin-konfig/smp/`. Nach Änderungen `/serverwahl reload` (Op).

| Schlüssel | Bedeutung |
|---|---|
| `ist-hub` | `true` nur auf dem Hub: Kisten-Klicks auswerten, `/hub` teleportiert zum Spawn |
| `hub-server` | Name des Hubs in `velocity.toml` `[servers]` (`hub`) |
| `kisten` | Liste `{welt, x, y, z, kategorie}`. Blockkoordinaten der Kisten |
| `kategorien.<name>` | `titel` (MiniMessage) und `server`: Liste `{name, anzeige, material, beschreibung, sperre}`. `name` = Server in `velocity.toml`. Leere Liste zeigt „Bald verfügbar“ |
| `sperre: eroeffnung` (je Server im Menü, optional) | bis zur Eröffnung Barriere mit `eroeffnung.text` statt Beitritt |
| `eroeffnung.datei` | gemeinsamer Merker „SMP eröffnet“, auf VM200 `/AMP/geteilt/status/smp-offen`. Leer = keine Sperre |
| `eroeffnung.ausloeser` (nur Hub) | `{objective, eintrag, ab}`: erreicht der Punktestand `ab`, legt der Hub die Datei an (einmal pro Sekunde geprüft, nie gelöscht) |
| `eroeffnung.beitritt-sperren` (nur SMP) | `true`: ohne Datei wird jeder Beitritt mit `eroeffnung.text` abgewiesen |

## Eröffnungssperre (Leitung 24.10., Weg mit Spawn & Welt abgestimmt)

Die Sperre sitzt **auf dem SMP selbst**: Solange `/AMP/geteilt/status/smp-offen` fehlt, lehnt es jeden Beitritt ab („Der Server öffnet am 27.11.“),
egal ob über die Kiste oder `/server smp`. Velocity lässt den Spieler dann im Hub. Ops und `serverwahl.vorab` kommen durch (Tests, Testlauf 21.11.).
Beide Server laufen auf VM200, deshalb reicht eine Datei als Merker. Kein Plugin-Kanal, der einen Spieler auf dem Ziel bräuchte.

- **Auslösen:** Das Hub-Datapack setzt bei der Eröffnung `#offen` in `insel_zustand` auf 1, der Hub legt binnen einer Sekunde die Datei an. Von Hand: `serverwahl oeffnen` (Hub- oder SMP-Konsole)
- **Zurücknehmen** (Proben): `serverwahl schliessen`. Der Hub löscht die Datei nie selbst, eine zurückgesetzte Hub-Welt schließt das SMP also nicht wieder.
  Für eine weitere Probe deshalb Datapack zurücksetzen (`#offen` = 0) **und** `serverwahl schliessen`
- **Stand:** `serverwahl status`
- **VM200** (30.10.): `/AMP/geteilt` ist im Container der gemeinsame Ordner `/srv/ampdata/mc-netzwerk-geteilt` (Bind-Mount, `../vm200/geteilt-einrichten.sh`), `status/` legt das Skript an
- **`/server` ausblenden:** ohne Rechte-Plugin auf Velocity nicht möglich, wegen der SMP-Sperre aber auch nicht mehr nötig

Neuer Server später (z. B. zweites SMP): Zeile in `velocity.toml` `[servers]`, Eintrag unter der passenden Kategorie, `/serverwahl reload`. Kein neuer Build.

**Kisten-Belegung (Leitung und Spawn & Welt, 24.10.; gleich im Hub, Welt `world`, Hub-Spawn 0/237/0 auf dem Brunnen, Blick Norden (seit 26.10.)):**

| Kiste | Position | Kategorie |
|---|---|---|
| links (vom Platz nach Osten gesehen, bestätigt Spawn & Welt) | 25/236/−9 | `smp`: SMP |
| | 27/236/−5 | `testwelt` (bald) |
| Mitte, Ender-Kiste | 28/236/0 | `alle`: alle Server |
| | 27/236/5 | `minigames` (bald) |
| rechts | 25/236/9 | `bald` |

Die Kisten öffnen sich nicht als Kiste (Klick wird abgefangen). WorldGuard sperrt im Hub `chest-access`, das Menü kommt trotzdem, weil das Plugin auch gesperrte Klicks auswertet.

Befehle: `/hub`, `/lobby` (alle), `/serverwahl reload`, `/serverwahl menue <kategorie>` (Op, zum Testen ohne Kiste).
Rechte: `serverwahl.hub` (alle), `serverwahl.admin` und `serverwahl.vorab` (Ops).

Weitere Befehle (Op/Konsole): `/serverwahl oeffnen`, `/serverwahl schliessen`, `/serverwahl status`.

## Bauen

Braucht ein JDK 25 (`winget install EclipseAdoptium.Temurin.25.JDK`) und einen Paper-26.3-Ordner, der schon einmal gestartet ist (dort liegen paper-api und Adventure unter `libraries/`).
Kein Gradle nötig.

```bash
CP_TRENNER=';' bash server/serverwahl/build.sh testserver/server "/c/Program Files/Eclipse Adoptium/jdk-25.0.4.101-hotspot/bin/javac.exe"
```

Unter Linux `CP_TRENNER` weglassen. Ergebnis: `server/serverwahl/build/serverwahl-1.0.0.jar` (nicht im Repo, `build/` ist ignoriert). Für VM200 lokal bauen und hochladen.

## Getestet

- 24.10., Testnetz (`../../testnetz/`): lädt auf Hub („Hub, 5 Kisten“) und SMP („Backend, 0 Kisten“), Paper 26.3-207, keine Fehler.
- 25.10., Testnetz-SMP ohne Client: `serverwahl status/oeffnen/schliessen` legen den Merker an und löschen ihn, Auslöser über `scoreboard players set #offen insel_zustand 1` legt ihn binnen einer Sekunde an
- 25.10., Testnetz-Hub mit der echten Hub-Welt (Spawn & Welt): Eröffnung aus dem Hub-Datapack legt den Merker an, `serverwahl schliessen` in der Hub-Konsole nimmt ihn zurück
- 26.10., Testnetz: Netherportal per Konsole gezündet bleibt bei geschlossenem Nether aus, nach `nether open` entsteht es (Gegenprobe).
  Eröffnungsbefehle liefen einmal (Phase 0 → 1, Tag, klares Wetter), nach Zurücksetzen erneut, nach SMP-Neustart nicht noch einmal
- Pascal 26.10.: Kiste → SMP, `/hub`, Eröffnung mit Countdown, Nether-Sperre
- **Offen:** Enderauge im Rahmen (braucht Client), Beitritts-Abweisung ohne Op mit Client (Kiste → Menü → Wechsel aufs SMP → `/hub` zurück). Dazu `testnetz/start.cmd`, Client auf `localhost:25577`.

## Stand der Weihnachtsinsel und Schlafanzeige (Pascal 03.12.)

- `/event` (Alias `/mission`): kurze Erklärung, dann Stufe, Prozent und je Wunsch gespendet/fehlt, mit anklickbarer Spendenzeile.
- Jede Spende geht an alle (wer, was, wie viel); was noch fehlt, steht in der Tab-Liste und in `/event`. Füllt sie die Stufe, folgt die Stufenmeldung.
- Tab-Liste: Block mit Stufe, Prozent und fehlenden Spenden (nur wo `mission.aktiv` und `tab-liste.aktiv`).
- Schlafanzeige: „<Name> liegt im Bett (1/3)“, „ist aufgestanden“, „Die Nacht wurde übersprungen. Guten Morgen!“ an alle in der Oberwelt,
  nur ab zwei Spielern (ohne Zuschauer). Abschalten mit `schlaf-meldung.aktiv: false`.
- Texte: `MissionAnzeige.java`, `SchlafMeldung.java`; Einspielen: `server/vm200/event/` (nur lokal, nicht im Repo).

## Countdown vor Nether und End in der Tab-Liste (Pascal 04.12.)

Termine mit `event: nether|end` zeigen ab 24 h vorher in der Tab-Liste direkt unter dem Insel-Stand eine fette Zeile mit der Restzeit (`🔥 Nether-Öffnung in 23:41 h`). Keine Bossbar mehr, die stört (nur die letzten `vorlauf` Sekunden des Dimensions-Events haben eine eigene). Braucht `tab-liste.aktiv`. Optional in `termin-event`: `countdown-tab-stunden` (24, 0 = aus), `countdown-nether`, `countdown-end` (Platzhalter `<zeit>`). Test: `RestzeitTest`; Einspielen: `server/vm200/tabcountdown/`.

## Update-Hinweis beim Beitritt (04.12.)

`update-hinweis:` (nur SMP-Config): `aktiv`, `version`, `zeilen` (MiniMessage). Wer schon einmal da war, bekommt die Zeilen 5 s nach dem nächsten
Beitritt genau einmal (gemerkt je Spieler in den Spielerdaten, Schlüssel `serverwahl:update_hinweis`); ganz neue Spieler werden still abgehakt.
Neues Update: `version` und `zeilen` ändern, `/serverwahl reload`, kein Neustart.

**Enderdrache** (`DrachenStaerke.java`, Config `drache:`, nur SMP, Pascal 07.12.): `basis` 200 Lebenspunkte + `je-spieler` 100 je weiterem Spieler im End (Zuschauer zählen nicht), ohne Obergrenze, steigt mit Nachzüglern, sinkt nie, Gesundheit anteilig. Braucht in `spigot.yml` `settings.attribute.maxHealth.max: 10000.0`, sonst ist bei 1024 Schluss.
