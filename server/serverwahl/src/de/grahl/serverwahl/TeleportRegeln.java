package de.grahl.serverwahl;

/** Reine Regeln für /sethome, /home, /spawn (Pascal 30.11.), ohne Server testbar. */
final class TeleportRegeln {

    private TeleportRegeln() {
    }

    /** Darf der Befehl dort gestartet werden? Ein Home setzen nur in der Oberwelt, /home und /spawn aus jeder Dimension (10.12.). */
    static boolean startErlaubt(String befehl, boolean inOberwelt) {
        return inOberwelt || !befehl.equals("sethome");
    }

    /** Verbleibende Abklingzeit in Millisekunden; 0 = frei. Zuletzt == null heißt: noch nie benutzt. */
    static long rest(Long zuletzt, long abklingzeit, long jetzt) {
        if (zuletzt == null) {
            return 0;
        }
        return Math.max(0, Math.min(abklingzeit, zuletzt + abklingzeit - jetzt));
    }

    /** „5 s“ bzw. „6:05 min“, aufgerundet auf ganze Sekunden. */
    static String zeitText(long millis) {
        long sekunden = (millis + 999) / 1000;
        return sekunden < 60 ? sekunden + " s" : String.format("%d:%02d min", sekunden / 60, sekunden % 60);
    }

    /** Liegt der Punkt waagerecht näher als {@code abstand} Blöcke am Weltspawn? Abstand 0 schaltet die Sperre ab. */
    static boolean zuNahAmSpawn(double x, double z, double spawnX, double spawnZ, int abstand) {
        double dx = x - spawnX;
        double dz = z - spawnZ;
        return dx * dx + dz * dz < (double) abstand * abstand;
    }

    /** Während der Aufwärmzeit: mehr als einen halben Block vom Startpunkt weg (Umschauen ist erlaubt). */
    static boolean bewegt(double x1, double y1, double z1, double x2, double y2, double z2) {
        double dx = x2 - x1;
        double dy = y2 - y1;
        double dz = z2 - z1;
        return dx * dx + dy * dy + dz * dz > 0.25;
    }

    /**
     * Liegt im Zielblock etwas Niedriges (neu gefallener Schnee, Teppich, Stufe bis halbe Höhe), wird der Spieler obendrauf gestellt.
     */
    static double standhoehe(double y, double blockOben, boolean durchlaessig) {
        return !durchlaessig && blockOben > y && blockOben - y <= 0.5 ? blockOben : y;
    }

    /** Kann ein Spieler dort stehen, ohne zu ersticken, abzustürzen oder zu brennen? */
    static boolean sicher(boolean bodenFest, boolean fussFrei, boolean kopfFrei, boolean fussGefahr, boolean kopfGefahr, boolean imWasser) {
        return fussFrei && kopfFrei && !fussGefahr && !kopfGefahr && (bodenFest || imWasser);
    }
}
