package de.grahl.serverwahl;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;

/** Spendenziele sichtbar (Pascal 03.12., freigegebene Texte): Spendenmeldung, Fehlliste, /event, Tab-Zeile. Aufruf: test/test.sh */
public final class MissionAnzeigeTest {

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

    private static String klick(Component c) {
        if (c.clickEvent() != null) {
            return c.clickEvent().toString();
        }
        return c.children().stream().map(MissionAnzeigeTest::klick).filter(s -> !s.isEmpty()).findFirst().orElse("");
    }

    private static MissionAnzeige.Wunsch w(String name, int gegeben, int ziel) {
        return new MissionAnzeige.Wunsch(Component.text(name), gegeben, ziel);
    }

    public static void main(String[] args) {
        Map<Component, Integer> eins = new LinkedHashMap<>();
        eins.put(Component.text("Goldbarren"), 64);
        pruefe("eine Sache", plain(MissionAnzeige.spende("Spielerin", eins)),
                "[Weihnachtsinsel] Spielerin hat 64x Goldbarren gespendet. Danke!");
        Map<Component, Integer> zwei = new LinkedHashMap<>(eins);
        zwei.put(Component.text("Rote Wolle"), 20);
        pruefe("zwei Sachen", plain(MissionAnzeige.spende("Leon", zwei)),
                "[Weihnachtsinsel] Leon hat gespendet: 64x Goldbarren, 20x Rote Wolle. Danke!");

        List<MissionAnzeige.Wunsch> stand = List.of(w("Kupferbarren", 576, 576), w("Goldbarren", 64, 288), w("Rote Wolle", 0, 576),
                w("Weiße Wolle", 0, 576), w("Kerzen (jede Farbe)", 93, 144));
        Component fehlt = MissionAnzeige.fehlt(3, 33, stand);
        pruefe("Fehlliste ohne Fertiges", plain(fehlt),
                "[Weihnachtsinsel] Stufe 3 bei 33 %. Es fehlen noch: 224x Goldbarren, 576x Rote Wolle, 576x Weiße Wolle, 51x Kerzen (jede Farbe)");
        pruefe("Fehlliste klickbar", klick(fehlt), ClickEvent.runCommand("/event spenden").toString());
        pruefe("alles voll → keine Zeile", plain(MissionAnzeige.fehlt(3, 100, List.of(w("Kupferbarren", 576, 576)))), "null");

        List<Component> u = MissionAnzeige.uebersicht(3, 4, "Der Baum wird geschmückt", 30,
                List.of(w("Kupferbarren", 576, 576), w("Goldbarren", 0, 288)));
        pruefe("Übersicht Zeilen", String.valueOf(u.size()), "4");
        pruefe("Übersicht Kopf", plain(u.get(0)), "❄ Weihnachtsinsel, Stufe 3/4: Der Baum wird geschmückt (30 %)");
        pruefe("Übersicht fertig", plain(u.get(1)), "  ✔ Kupferbarren 576/576");
        pruefe("Übersicht offen", plain(u.get(2)), "  • Goldbarren 0/288, fehlen 288");
        pruefe("Übersicht Spendenzeile", plain(u.get(3)), "» Hier klicken zum Spenden «");
        pruefe("Übersicht klickbar", klick(u.get(3)), ClickEvent.runCommand("/event spenden").toString());

        pruefe("Tab laufend", plain(MissionAnzeige.tab(3, 4, 30, stand)), String.join("\n",
                "❄ Weihnachtsinsel: Stufe 3/4, 30 %", "Es fehlen noch:", "224x Goldbarren", "576x Rote Wolle", "576x Weiße Wolle",
                "51x Kerzen (jede Farbe)", "Spenden mit /event"));
        pruefe("Tab nichts offen", plain(MissionAnzeige.tab(3, 4, 100, List.of(w("Kupferbarren", 576, 576)))),
                String.join("\n", "❄ Weihnachtsinsel: Stufe 3/4, 100 %", "Details mit /event"));
        pruefe("Tab fertig", plain(MissionAnzeige.tab(5, 4, 100, List.of())), "❄ Weihnachtsinsel: fertig, danke an alle!");
        pruefe("Tab vor Start", plain(MissionAnzeige.tab(0, 4, 0, List.of())), "null");

        System.out.println(fehler == 0 ? "MissionAnzeige: alle Fälle bestanden" : fehler + " Fälle fehlgeschlagen");
        System.exit(fehler == 0 ? 0 : 1);
    }
}
