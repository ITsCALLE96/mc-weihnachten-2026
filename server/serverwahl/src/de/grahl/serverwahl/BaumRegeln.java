package de.grahl.serverwahl;

import java.util.List;
import java.util.Set;

/**
 * Regeln des Weihnachtsbaums ohne Server-Bezug (Pascal 05.12.): 17 Plätze (1 Spitze, 8 Zweige, 8 am Boden), welche Deko wohin darf,
 * wo sie sichtbar wird und wie viel Abstand Bäume brauchen. Deko wird am item_model im Namensraum „weihnachten“ erkannt.
 */
final class BaumRegeln {

    enum Art { SPITZE, ZWEIG, BODEN }

    /** Lage relativ zur Mitte des Bodenfelds, in Blöcken; Größe = Skalierung der Anzeige, Drehung in Grad nach außen */
    record Ort(double x, double y, double z, double groesse, double drehung) {
    }

    static final int SLOTS = 17;

    private static final int[] GUI = { 4, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 25, 26 };

    private static final Set<String> SPITZE = Set.of("stern", "laterne_stern");
    private static final Set<String> ZWEIG = Set.of("kugel_rot", "kugel_gold", "kugel_blau", "kugel_gruen", "kugel_silber",
            "lichterkette", "zuckerstange", "lebkuchen", "birne_rot", "birne_gelb", "birne_blau", "birne_gruen");
    private static final Set<String> BODEN = Set.of("geschenk_rot", "geschenk_gruen", "geschenk_blau", "geschenk_gold", "geschenk_lila",
            "geschenk_weiss", "schneemann", "rentier", "rentier_braun", "schlitten", "laterne_stern", "kerze_glas", "schneekugel",
            "plaetzchen_teller", "heisse_schokolade", "christstollen", "bratapfel");

    /** gibt /serverwahl baum geben zum Ausprobieren */
    static final List<String> TESTSATZ = List.of("stern", "kugel_rot", "kugel_gold", "kugel_blau", "kugel_gruen", "kugel_silber", "lichterkette",
            "zuckerstange", "lebkuchen", "geschenk_rot", "geschenk_blau", "geschenk_gold", "geschenk_gruen", "schneemann", "rentier",
            "laterne_stern", "kerze_glas", "schneekugel", "plaetzchen_teller");

    // Anhänger: erst unten an den vier Seiten, dann weiter oben über Eck; jeweils außen unter einer Astspitze (Etagen in tools/baum.mjs)
    private static final double[][] AST = {
            { 0, 0.78, 0.76, 0 }, { 0.76, 0.78, 0, 90 }, { 0, 0.78, -0.76, 180 }, { -0.76, 0.78, 0, 270 },
            { 0.40, 1.45, 0.40, 45 }, { 0.40, 1.45, -0.40, 135 }, { -0.40, 1.45, -0.40, 225 }, { -0.40, 1.45, 0.40, 315 } };
    // Lichterketten: je Zweigplatz ein eigener Ring {Höhe, Halbmesser}
    private static final double[][] RING = {
            { 1.10, 0.62 }, { 0.74, 0.82 }, { 1.43, 0.52 }, { 0.93, 0.72 }, { 1.74, 0.40 }, { 1.28, 0.57 }, { 2.02, 0.29 }, { 1.58, 0.46 } };
    // Boden: erst die vier Seiten, dann die Ecken {x, z, Drehung, Größenfaktor}
    private static final double[][] FELD = {
            { 0, 1.18, -12, 1.0 }, { 1.18, 0, 108, 0.75 }, { 0, -1.18, 155, 0.9 }, { -1.18, 0, 280, 0.7 },
            { 0.92, 0.92, 67, 0.85 }, { 0.92, -0.92, 120, 1.0 }, { -0.92, -0.92, 233, 0.72 }, { -0.92, 0.92, 295, 0.88 } };

    private BaumRegeln() {
    }

    static int guiSlot(int slot) {
        return GUI[slot];
    }

    static int slotVonGui(int gui) {
        for (int i = 0; i < GUI.length; i++) {
            if (GUI[i] == gui) {
                return i;
            }
        }
        return -1;
    }

    static Art art(int slot) {
        return slot == 0 ? Art.SPITZE : slot <= 8 ? Art.ZWEIG : Art.BODEN;
    }

    private static boolean passt(Art art, String modell) {
        return (art == Art.SPITZE ? SPITZE : art == Art.ZWEIG ? ZWEIG : BODEN).contains(modell);
    }

    /** erster freie passende Platz, sonst -1 */
    static int freierSlot(Set<Integer> belegt, String modell) {
        if (modell == null) {
            return -1;
        }
        for (int i = 0; i < SLOTS; i++) {
            if (!belegt.contains(i) && passt(art(i), modell)) {
                return i;
            }
        }
        return -1;
    }

    static Ort ort(int slot, String modell) {
        if (slot == 0) {
            return new Ort(0, 2.62, 0, 0.6, 0);
        }
        if (slot <= 8) {
            if (modell.equals("lichterkette")) { // Ringmodell mit Halbmesser 8 Einheiten: Größe 1 = Halbmesser 0,5
                double[] r = RING[slot - 1];
                return new Ort(0, r[0], 0, 2 * r[1], slot * 22.5);
            }
            double[] a = AST[slot - 1];
            return new Ort(a[0], a[1], a[2], 0.45, a[3]);
        }
        double[] f = FELD[slot - 9];
        double groesse = f[3] * switch (modell) {
            case "rentier", "rentier_braun" -> 0.44;
            case "schlitten" -> 0.35;
            case "schneemann" -> 0.52;
            default -> 0.6;
        };
        // die Bodenmodelle stehen auf y = 0 im Modell, ihre Mitte liegt eine halbe Größe darüber
        return new Ort(f[0], groesse / 2, f[1], groesse, f[2]);
    }

    /** zwei 3×3-Flächen mit 3 Höhe überschneiden sich */
    static boolean ueberlappt(int dx, int dy, int dz) {
        return Math.abs(dx) < 3 && Math.abs(dy) < 3 && Math.abs(dz) < 3;
    }
}
