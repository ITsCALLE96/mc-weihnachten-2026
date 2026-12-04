package de.grahl.serverwahl;

/** Countdown-Leiste vor Nether/End (Pascal 04.12.): Restzeit als Text. Aufruf: test/test.sh */
public final class RestzeitTest {

    private static int fehler;

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = ist.equals(soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    public static void main(String[] args) {
        long std = 3_600_000L;
        pruefe("genau 24 h", Restzeit.text(24 * std), "24 Std. 0 Min.");
        pruefe("angebrochene Minute zählt voll", Restzeit.text(23 * std + 44 * 60_000 + 1), "23 Std. 45 Min.");
        pruefe("genau 1 h", Restzeit.text(std), "1 Std. 0 Min.");
        pruefe("unter 1 h mit Sekunden", Restzeit.text(59 * 60_000 + 5_000), "59:05 Min.");
        pruefe("angebrochene Sekunde zählt voll", Restzeit.text(75_001), "1:16 Min.");
        pruefe("abgelaufen", Restzeit.text(-5), "0:00 Min.");
        pruefe("Leiste: im Fenster", Restzeit.zeigen(24 * std, 24, 75), true);
        pruefe("Leiste: noch zu früh", Restzeit.zeigen(24 * std + 1000, 24, 75), false);
        pruefe("Leiste: Event übernimmt", Restzeit.zeigen(75_000, 24, 75), false);
        pruefe("Leiste: abgeschaltet", Restzeit.zeigen(std, 0, 75), false);
        pruefe("Balken halb", Restzeit.anteil(12 * std, 24), 0.5f);

        System.out.println(fehler == 0 ? "Restzeit: alle Fälle bestanden" : fehler + " Fälle fehlgeschlagen");
        System.exit(fehler == 0 ? 0 : 1);
    }
}
