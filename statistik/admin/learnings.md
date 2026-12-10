# Learnings und Vorfälle

Wird im Admin-Bereich der Statistik-Website als Zeitleiste angezeigt. **Dieses Repo ist öffentlich:** keine
Spielernamen, keine Adressen, keine Zugangsdaten, keine Sicherheits- oder Anti-Cheat-Einzelheiten.

Format je Eintrag (Datum, Titel, drei Zeilen):

    ## JJJJ-MM-TT · Titel
    - Was: …
    - Ursache: …
    - Lösung: …

## 2026-12-10 · Jede Team-Farbe nur noch einmal
- Was: Zwei Teams konnten dieselbe Farbe haben, auch das Rot der Admins.
- Ursache: Beim Gründen und beim Farbwechsel wurde nicht geprüft, ob die Farbe schon vergeben ist.
- Lösung: Der Server lehnt vergebene Farben ab, Rot bleibt den Admins. Bestehende Teams behalten ihre Farbe.

## 2026-12-10 · Teams ohne Leiter waren handlungsunfähig
- Was: War der Leiter nicht da, konnte niemand einladen oder verwalten.
- Ursache: Nur eine einzige Rolle durfte etwas tun.
- Lösung: Neue Rolle „Mod“, Nachfolge-Regel beim Austritt und eine Admin-Steuerung im Discord.

## 2026-12-08 · PS5 kam nicht mehr auf den Server
- Was: Nach dem Bedrock-Update scheiterte die PS5 beim Verbinden, der PC ging.
- Ursache: Die Konsole verlangt seit dem Update eine verschlüsselte Verbindungsanfrage. Am Server kam gar nichts an.
- Lösung: Zertifikat eingerichtet. Merken: Es läuft im März 2027 ab, und Beitritt geht nur über den Servernamen.

## 2026-12-08 · Bedrock-Update sperrt alle Bedrock-Spieler aus
- Was: Am Erscheinungstag der neuen Bedrock-Version kam niemand mehr rein.
- Ursache: Die Übersetzungs-Software (Geyser) kannte die neue Version noch nicht.
- Lösung: Geyser aktualisiert, nur der Proxy musste neu starten. Bei Bedrock-Updates zuerst hier nachsehen.

## 2026-12-05 · Karte nach dem Nether „weg“
- Was: Nach einem Besuch im Nether zeigte die Minimap eine leere Karte.
- Ursache: Die Welt-Kennung wurde nur beim Beitritt geschickt, nicht beim Dimensionswechsel.
- Lösung: Kennung nach jedem Weltwechsel senden. Die alten Karten waren die ganze Zeit noch da.

## 2026-12-04 · Gleiten am Spawn startete nicht von allein
- Was: Spieler stürzten ab, wenn sie nicht wie wild die Leertaste drückten.
- Ursache: Wahrscheinlich endete die Flugzone genau am Inselrand (nicht bewiesen).
- Lösung: Zone vergrößert, danach fünf von fünf Sprüngen sauber.

## 2026-12-04 · Abzeichen liefen aus ihrem Kasten
- Was: Auf der Statistikseite ragten Kästen über den Rand.
- Ursache: Zwei verschiedene Elemente trugen denselben Stil-Namen.
- Lösung: Eigener Name für den Kasten.

## 2026-12-03 · Anti-Cheat bremste normales Farmen
- Was: Beim schnellen Abbauen wurden Blöcke zurückgesetzt.
- Ursache: Eine Prüfung wertete ganz normales Farmen als Schummeln.
- Lösung: Anti-Cheat aktualisiert und die Prüfung entschärft. Fehlalarme sieht man jetzt oben in der Übersicht.

## 2026-11-03 · Stündliche Sicherung machte Ruckler
- Was: Während jeder Sicherung lahmte der Server rund vier Minuten.
- Ursache: Jede Vollsicherung las die komplette Welt neu ein.
- Lösung: Auf Sicherungen umgestellt, die nur Änderungen speichern, mit gebremstem Plattenzugriff.
