package de.grahl.serverwahl;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;

/** Schlafmeldung (Pascal 03.12., Option 1): benötigte Schläfer wie Vanilla und die Chattexte. Aufruf: test/test.sh */
public final class SchlafMeldungTest {

    private static int fehler;

    private static void pruefe(String fall, String ist, String soll) {
        boolean ok = ist.equals(soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    private static String plain(Component c) {
        return c == null ? "null" : PlainTextComponentSerializer.plainText().serialize(c);
    }

    private static String noetig(int zaehlende, int prozent) {
        return String.valueOf(SchlafMeldung.noetig(zaehlende, prozent));
    }

    public static void main(String[] args) {
        pruefe("25 % von 8 = 2", noetig(8, 25), "2");
        pruefe("25 % von 9 aufrunden = 3", noetig(9, 25), "3");
        pruefe("mindestens 1", noetig(2, 0), "1");
        pruefe("100 % von 3", noetig(3, 100), "3");

        pruefe("hinlegen", plain(SchlafMeldung.hinlegen("Leon", 1, 3, 8)), "Leon liegt im Bett (1/3)");
        pruefe("aufstehen", plain(SchlafMeldung.aufstehen("Leon", 0, 3, 8)), "Leon ist aufgestanden (0/3)");
        pruefe("allein: keine Meldung", plain(SchlafMeldung.hinlegen("Leon", 1, 1, 1)), "null");
        pruefe("übersprungen", plain(SchlafMeldung.uebersprungen(8)), "Die Nacht wurde übersprungen. Guten Morgen!");
        pruefe("übersprungen allein: keine", plain(SchlafMeldung.uebersprungen(1)), "null");

        System.out.println(fehler == 0 ? "SchlafMeldung: alle Fälle bestanden" : fehler + " Fälle fehlgeschlagen");
        System.exit(fehler == 0 ? 0 : 1);
    }
}
