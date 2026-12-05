package de.grahl.serverwahl;

import java.util.HashSet;
import java.util.Set;

/** Weihnachtsbaum zum Selberschmücken (Pascal 05.12.): Plätze, Deko-Regeln, Abstände. Aufruf: test/test.sh */
public final class BaumRegelnTest {

    private static int fehler;

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = ist.equals(soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    public static void main(String[] args) {
        java.util.Set<Integer> voll = new java.util.HashSet<>();
        for (String m : BaumRegeln.TESTSATZ) {
            int s = BaumRegeln.freierSlot(voll, m);
            if (s >= 0) {
                voll.add(s);
            }
        }
        pruefe("Testsatz füllt den ganzen Baum", voll.size(), BaumRegeln.SLOTS);
        // Optik 05.12.: nichts ragt aus den 3×3 Blöcken, Lichterketten laufen als Ring um den Stamm, Anhänger hängen außen am Ast
        for (int i = 1; i < BaumRegeln.SLOTS; i++) {
            BaumRegeln.Ort o = BaumRegeln.ort(i, i <= 8 ? "kugel_rot" : "geschenk_rot");
            pruefe("Platz " + i + " bleibt auf 3×3", Math.max(Math.abs(o.x()), Math.abs(o.z())) + o.groesse() / 2 <= 1.5001, true);
            if (i <= 8) {
                double r = Math.hypot(o.x(), o.z());
                pruefe("Anhänger " + i + " außen am Ast", i <= 4 ? r > 0.7 && r < 0.85 && o.y() < 1.0 : r > 0.5 && r < 0.65 && o.y() > 1.3, true);
                BaumRegeln.Ort k = BaumRegeln.ort(i, "lichterkette");
                pruefe("Lichterkette " + i + " rund um den Stamm", k.x() == 0 && k.z() == 0 && k.groesse() >= 0.5 && k.groesse() <= 2.0, true);
            }
        }
        pruefe("zwei Lichterketten liegen nicht aufeinander", BaumRegeln.ort(1, "lichterkette").y() != BaumRegeln.ort(2, "lichterkette").y(), true);
        pruefe("Geschenke verschieden groß", BaumRegeln.ort(9, "geschenk_rot").groesse() != BaumRegeln.ort(10, "geschenk_rot").groesse(), true);
        pruefe("17 Plätze", BaumRegeln.SLOTS, 17);
        Set<Integer> gui = new HashSet<>();
        int[] je = new int[3];
        for (int i = 0; i < BaumRegeln.SLOTS; i++) {
            gui.add(BaumRegeln.guiSlot(i));
            pruefe("GUI-Platz " + i + " führt zurück", BaumRegeln.slotVonGui(BaumRegeln.guiSlot(i)), i);
            je[BaumRegeln.art(i).ordinal()]++;
        }
        pruefe("alle GUI-Plätze verschieden", gui.size(), 17);
        pruefe("1 Spitze, 8 Zweige, 8 Boden", je[0] + "/" + je[1] + "/" + je[2], "1/8/8");
        pruefe("Füllfeld ist kein Platz", BaumRegeln.slotVonGui(13), -1);
        pruefe("außerhalb ist kein Platz", BaumRegeln.slotVonGui(40), -1);

        pruefe("Stern an die Spitze", BaumRegeln.freierSlot(Set.of(), "stern"), 0);
        pruefe("zweiter Stern hat keinen Platz", BaumRegeln.freierSlot(Set.of(0), "stern"), -1);
        pruefe("Sternlaterne: erst Spitze", BaumRegeln.freierSlot(Set.of(), "laterne_stern"), 0);
        pruefe("Sternlaterne: dann Boden", BaumRegeln.freierSlot(Set.of(0), "laterne_stern"), 9);
        pruefe("Kugel an den Zweig", BaumRegeln.freierSlot(Set.of(), "kugel_gold"), 1);
        pruefe("nächste Kugel daneben", BaumRegeln.freierSlot(Set.of(1), "kugel_rot"), 2);
        pruefe("Zweige voll", BaumRegeln.freierSlot(Set.of(1, 2, 3, 4, 5, 6, 7, 8), "kugel_rot"), -1);
        pruefe("Geschenk unter den Baum", BaumRegeln.freierSlot(Set.of(), "geschenk_lila"), 9);
        pruefe("Mütze gehört nicht an den Baum", BaumRegeln.freierSlot(Set.of(), "weihnachtsmuetze"), -1);
        pruefe("Baum nicht in den Baum", BaumRegeln.freierSlot(Set.of(), "weihnachtsbaum"), -1);
        pruefe("ohne Modell nichts", BaumRegeln.freierSlot(Set.of(), null), -1);
        for (String m : BaumRegeln.TESTSATZ) {
            pruefe("Testsatz passt: " + m, BaumRegeln.freierSlot(Set.of(), m) >= 0, true);
        }

        Set<String> orte = new HashSet<>();
        for (int i = 0; i < BaumRegeln.SLOTS; i++) {
            BaumRegeln.Ort o = BaumRegeln.ort(i, "geschenk_rot");
            orte.add(o.x() + "/" + o.y() + "/" + o.z());
            pruefe("Platz " + i + " bleibt im 3×3×3", Math.abs(o.x()) <= 1.2 && Math.abs(o.z()) <= 1.2 && o.y() >= 0 && o.y() <= 2.8, true);
        }
        pruefe("kein Platz doppelt", orte.size(), 17);
        pruefe("Geschenk steht auf dem Boden", BaumRegeln.ort(9, "geschenk_rot").y(), BaumRegeln.ort(9, "geschenk_rot").groesse() / 2);

        pruefe("gleiche Stelle überlappt", BaumRegeln.ueberlappt(0, 0, 0), true);
        pruefe("zwei Blöcke daneben überlappt", BaumRegeln.ueberlappt(2, 0, -2), true);
        pruefe("drei Blöcke daneben ist frei", BaumRegeln.ueberlappt(3, 0, 0), false);
        pruefe("Stockwerk darüber ist frei", BaumRegeln.ueberlappt(0, 3, 0), false);

        if (fehler > 0) {
            System.out.println(fehler + " FEHLER");
            System.exit(1);
        }
        System.out.println("BaumRegeln: alles in Ordnung");
    }
}
