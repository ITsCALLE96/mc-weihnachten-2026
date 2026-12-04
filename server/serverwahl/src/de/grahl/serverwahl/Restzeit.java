package de.grahl.serverwahl;

/** Countdown vor Nether/End in der Tab-Liste (Pascal 04.12.): reine Rechnerei, ohne Bukkit (Test: RestzeitTest) */
final class Restzeit {

    /** ab 1 h „23:41 h“, darunter „59 Min.“; angebrochene Minuten zählen voll */
    static String text(long ms) {
        long min = (Math.max(0, ms) + 59_999) / 60_000;
        if (min >= 60) {
            return min / 60 + ":" + (min % 60 < 10 ? "0" : "") + min % 60 + " h";
        }
        return min + " Min.";
    }

    /** Zeile zeigen: höchstens stunden vorher (0 = aus), bis zum Zeitpunkt */
    static boolean zeigen(long ms, int stunden) {
        return stunden > 0 && ms > 0 && ms <= stunden * 3_600_000L;
    }
}
