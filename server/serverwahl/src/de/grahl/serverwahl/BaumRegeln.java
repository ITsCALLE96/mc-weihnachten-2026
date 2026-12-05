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

    // Zweige: unten an den vier Seiten, darüber an den vier Ecken der zweiten Etage (passt zum Modell in tools/deko.mjs)
    private static final double[][] AST = {
            { 0, 0.58, 0.80, 0 }, { 0.80, 0.58, 0, 90 }, { 0, 0.58, -0.80, 180 }, { -0.80, 0.58, 0, 270 },
            { 0.56, 1.08, 0.56, 45 }, { 0.56, 1.08, -0.56, 135 }, { -0.56, 1.08, -0.56, 225 }, { -0.56, 1.08, 0.56, 315 } };
    // Boden: erst die vier Seiten, dann die Ecken
    private static final double[][] FELD = {
            { 0, 1.05, 0 }, { 1.05, 0, 90 }, { 0, -1.05, 180 }, { -1.05, 0, 270 },
            { 0.95, 0.95, 45 }, { 0.95, -0.95, 135 }, { -0.95, -0.95, 225 }, { -0.95, 0.95, 315 } };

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
            double[] a = AST[slot - 1];
            return new Ort(a[0], a[1], a[2], modell.equals("lichterkette") ? 0.55 : 0.5, a[3]);
        }
        double[] f = FELD[slot - 9];
        double groesse = switch (modell) {
            case "rentier", "rentier_braun" -> 0.45;
            case "schlitten" -> 0.35;
            case "schneemann" -> 0.5;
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
