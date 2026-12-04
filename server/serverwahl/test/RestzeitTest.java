package de.grahl.serverwahl;

/** Countdown vor Nether/End in der Tab-Liste (Pascal 04.12.): Restzeit als Text. Aufruf: test/test.sh */
public final class RestzeitTest {

    private static int fehler;

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = ist.equals(soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    private static String klartext(net.kyori.adventure.text.Component c) {
        return net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer.plainText().serialize(c);
    }

    public static void main(String[] args) {
        long std = 3_600_000L;
        pruefe("genau 24 h", Restzeit.text(24 * std), "24:00 h");
        pruefe("angebrochene Minute zählt voll", Restzeit.text(23 * std + 40 * 60_000 + 1), "23:41 h");
        pruefe("Minuten zweistellig", Restzeit.text(2 * std + 5 * 60_000), "2:05 h");
        pruefe("genau 1 h", Restzeit.text(std), "1:00 h");
        pruefe("kurz unter 1 h bleibt 1 h", Restzeit.text(std - 1000), "1:00 h");
        pruefe("unter 1 h in Minuten", Restzeit.text(59 * 60_000), "59 Min.");
        pruefe("letzte Minute", Restzeit.text(5_000), "1 Min.");
        pruefe("Tab: im Fenster", Restzeit.zeigen(24 * std, 24), true);
        pruefe("Tab: noch zu früh", Restzeit.zeigen(24 * std + 1000, 24), false);
        pruefe("Tab: bis zum Schluss", Restzeit.zeigen(1, 24), true);
        pruefe("Tab: vorbei", Restzeit.zeigen(0, 24), false);
        pruefe("Tab: abgeschaltet", Restzeit.zeigen(std, 0), false);

        var fuss = net.kyori.adventure.text.Component.text("Fuss");
        var insel = net.kyori.adventure.text.Component.text("Insel");
        var uhr = net.kyori.adventure.text.Component.text("Uhr");
        pruefe("Tab-Fuß ohne Blöcke unverändert", klartext(TabAnzeige.fuss(fuss, null, null)), "Fuss");
        pruefe("Tab-Fuß: Countdown direkt unter dem Insel-Stand", klartext(TabAnzeige.fuss(fuss, insel, uhr)), "\nInsel\nUhr\nFuss");
        pruefe("Tab-Fuß: nur Countdown", klartext(TabAnzeige.fuss(fuss, null, uhr)), "\nUhr\nFuss");
        pruefe("Tab-Fuß ohne festen Fuß", klartext(TabAnzeige.fuss(null, insel, null)), "Insel");

        System.out.println(fehler == 0 ? "Restzeit: alle Fälle bestanden" : fehler + " Fälle fehlgeschlagen");
        System.exit(fehler == 0 ? 0 : 1);
    }
}
