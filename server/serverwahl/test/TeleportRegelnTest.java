package de.grahl.serverwahl;

import java.io.File;
import java.nio.file.Files;
import java.util.UUID;

/**
 * Test für /sethome, /home, /spawn (Pascal 30.11.): Abklingzeiten, Spawn-Abstand, Bewegung, sicherer Zielort und Speicher.
 * Aufruf: test/test.sh <paper-ordner>   (nach build.sh)
 */
public final class TeleportRegelnTest {

    private static int fehler;

    private static void pruefe(String fall, boolean ok) {
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK    " : "FEHLER") + " " + fall);
    }

    public static void main(String[] args) throws Exception {
        long min = 60_000L;
        pruefe("nie benutzt: sofort frei", TeleportRegeln.rest(null, 10 * min, 1_000_000L) == 0);
        pruefe("gerade benutzt: volle Zeit", TeleportRegeln.rest(1_000_000L, 10 * min, 1_000_000L) == 10 * min);
        pruefe("halb vorbei", TeleportRegeln.rest(1_000_000L, 10 * min, 1_000_000L + 4 * min) == 6 * min);
        pruefe("abgelaufen: frei", TeleportRegeln.rest(1_000_000L, 10 * min, 1_000_000L + 11 * min) == 0);
        pruefe("Uhr zurückgestellt: höchstens volle Zeit", TeleportRegeln.rest(9_000_000L, 10 * min, 1_000_000L) == 10 * min);

        pruefe("unter einer Minute in Sekunden, aufgerundet", TeleportRegeln.zeitText(4_001L).equals("5 s"));
        pruefe("Minuten und Sekunden", TeleportRegeln.zeitText(6 * min + 5_000L).equals("6:05 min"));
        pruefe("genau 30 Minuten", TeleportRegeln.zeitText(30 * min).equals("30:00 min"));

        // Seit 10.12.: nach Hause und zum Spawn geht es aus jeder Dimension, ein Home setzen nur in der Oberwelt
        pruefe("sethome in der Oberwelt", TeleportRegeln.startErlaubt("sethome", true));
        pruefe("sethome nicht in Nether oder End", !TeleportRegeln.startErlaubt("sethome", false));
        pruefe("home aus der Oberwelt", TeleportRegeln.startErlaubt("home", true));
        pruefe("home aus Nether oder End", TeleportRegeln.startErlaubt("home", false));
        pruefe("spawn aus der Oberwelt", TeleportRegeln.startErlaubt("spawn", true));
        pruefe("spawn aus Nether oder End", TeleportRegeln.startErlaubt("spawn", false));

        pruefe("am Spawn verboten",TeleportRegeln.zuNahAmSpawn(-16, 16, -16, 16, 150));
        pruefe("149 Blöcke: noch zu nah", TeleportRegeln.zuNahAmSpawn(133, 16, -16, 16, 150));
        pruefe("150 Blöcke: erlaubt", !TeleportRegeln.zuNahAmSpawn(134, 16, -16, 16, 150));
        pruefe("Abstand zählt waagerecht in der Luftlinie", !TeleportRegeln.zuNahAmSpawn(91, 123, -16, 16, 150));
        pruefe("Abstand 0 schaltet die Sperre ab", !TeleportRegeln.zuNahAmSpawn(-16, 16, -16, 16, 0));

        pruefe("stillstehen ist keine Bewegung", !TeleportRegeln.bewegt(10.5, 64, 3.5, 10.5, 64, 3.5));
        pruefe("leichtes Wackeln zählt nicht", !TeleportRegeln.bewegt(10.5, 64, 3.5, 10.7, 64, 3.6));
        pruefe("ein Schritt zählt", TeleportRegeln.bewegt(10.5, 64, 3.5, 11.2, 64, 3.5));
        pruefe("springen zählt", TeleportRegeln.bewegt(10.5, 64, 3.5, 10.5, 65, 3.5));

        pruefe("fester Boden, Platz zum Stehen", TeleportRegeln.sicher(true, true, true, false, false, false));
        pruefe("kein Boden", !TeleportRegeln.sicher(false, true, true, false, false, false));
        pruefe("im Wasser ohne Boden ist in Ordnung", TeleportRegeln.sicher(false, true, true, false, false, true));
        pruefe("Kopf im Block", !TeleportRegeln.sicher(true, true, false, false, false, false));
        pruefe("Füße im Block", !TeleportRegeln.sicher(true, false, true, false, false, false));
        pruefe("Lava an den Füßen", !TeleportRegeln.sicher(true, true, true, true, false, false));
        pruefe("Gefahr am Kopf", !TeleportRegeln.sicher(true, true, true, false, true, false));

        // Neu gefallener Schnee oder ein Teppich auf dem Home: obendrauf stellen statt ablehnen
        pruefe("auf 2 Schneelagen anheben", TeleportRegeln.standhoehe(64.0, 64.125, false) == 64.125);
        pruefe("auf Teppich anheben", TeleportRegeln.standhoehe(64.0, 64.0625, false) == 64.0625);
        pruefe("auf halbe Stufe anheben", TeleportRegeln.standhoehe(64.0, 64.5, false) == 64.5);
        pruefe("ganzer Block: nicht anheben", TeleportRegeln.standhoehe(64.0, 65.0, false) == 64.0);
        pruefe("durchlässig (Gras, Wasser): Höhe bleibt", TeleportRegeln.standhoehe(64.0, 65.0, true) == 64.0);
        pruefe("steht schon darüber: Höhe bleibt", TeleportRegeln.standhoehe(64.5, 64.125, false) == 64.5);

        // Speicher: Homes und Abklingzeiten überstehen einen Neustart
        File datei = new File(Files.createTempDirectory("tp").toFile(), "homes.yml");
        UUID a = UUID.fromString("00000000-0000-4000-8000-00000000000a");
        UUID b = UUID.fromString("00000000-0000-4000-8000-00000000000b");
        TeleportSpeicher s = new TeleportSpeicher(datei);
        pruefe("leer: kein Home", s.home(a) == null && s.zuletzt(a, "home") == null);
        pruefe("speichern klappt", s.homeSetzen(a, new TeleportSpeicher.Ort("world", 501.3, -20, -1192.1, 90.5f, -12f)));
        s.benutzt(a, "home", 123_456L);
        s.benutzt(b, "spawn", 7L);
        TeleportSpeicher neu = new TeleportSpeicher(datei);
        TeleportSpeicher.Ort h = neu.home(a);
        pruefe("Home nach Neustart da", h != null && h.welt().equals("world") && h.x() == 501.3 && h.y() == -20 && h.z() == -1192.1);
        pruefe("Blickrichtung bleibt", h != null && h.yaw() == 90.5f && h.pitch() == -12f);
        pruefe("Abklingzeit nach Neustart da", Long.valueOf(123_456L).equals(neu.zuletzt(a, "home")));
        pruefe("je Spieler und Befehl getrennt", neu.zuletzt(a, "spawn") == null && Long.valueOf(7L).equals(neu.zuletzt(b, "spawn")) && neu.home(b) == null);
        neu.homeSetzen(a, new TeleportSpeicher.Ort("world", 1, 70, 2, 0f, 0f));
        pruefe("ein Home je Spieler: neu ersetzt alt", new TeleportSpeicher(datei).home(a).x() == 1);
        Files.writeString(datei.toPath(), "spieler: [kaputt");
        TeleportSpeicher kaputt = new TeleportSpeicher(datei);
        pruefe("kaputte Datei: nichts wird überschrieben", !kaputt.homeSetzen(b, new TeleportSpeicher.Ort("world", 5, 70, 5, 0f, 0f))
                && Files.readString(datei.toPath()).equals("spieler: [kaputt"));

        if (fehler > 0) {
            System.out.println(fehler + " Fehler");
            System.exit(1);
        }
        System.out.println("Teleport: alle Fälle ok");
    }
}
