package de.grahl.serverwahl;

/** Countdown-Leiste vor Nether/End (Pascal 04.12.): reine Rechnerei, ohne Bukkit (Test: RestzeitTest) */
final class Restzeit {

    /** ab 1 h „23 Std. 45 Min.“, darunter „59:05 Min.“; angebrochene Einheiten zählen voll */
    static String text(long ms) {
        long rest = Math.max(0, ms);
        if (rest >= 3_600_000L) {
            long min = (rest + 59_999) / 60_000;
            return min / 60 + " Std. " + min % 60 + " Min.";
        }
        long sek = (rest + 999) / 1000;
        return sek / 60 + ":" + (sek % 60 < 10 ? "0" : "") + sek % 60 + " Min.";
    }

    /** Leiste zeigen: höchstens stunden vorher (0 = aus), bis das Dimensions-Event (vorlauf s) mit eigener Leiste übernimmt */
    static boolean zeigen(long ms, int stunden, int vorlauf) {
        return stunden > 0 && ms <= stunden * 3_600_000L && ms > vorlauf * 1000L;
    }

    static float anteil(long ms, int stunden) {
        return (float) Math.max(0.0, Math.min(1.0, ms / (stunden * 3_600_000.0)));
    }
}
