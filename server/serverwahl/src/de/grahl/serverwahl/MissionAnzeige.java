package de.grahl.serverwahl;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.TextComponent;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;

/**
 * Chat- und Tab-Texte zum Stand der Weihnachtsinsel (Spielerwunsch, Texte freigegeben von Pascal 03.12.): Meldung an alle bei jeder Spende,
 * /event mit Erklärung und ganzer Liste, Stand und fehlende Spenden in der Tab-Liste. Nur Texte, ohne Bukkit (Test: MissionAnzeigeTest).
 */
final class MissionAnzeige {

    record Wunsch(Component name, int gegeben, int ziel) {
        int fehlt() {
            return Math.max(0, ziel - gegeben);
        }
    }

    private static Component praefix() {
        return Component.text("[Weihnachtsinsel] ", NamedTextColor.GOLD, TextDecoration.BOLD);
    }

    private static Component klickbar(Component c) {
        return c.clickEvent(ClickEvent.runCommand("/event spenden"))
                .hoverEvent(HoverEvent.showText(Component.text("Klicken zum Spenden")));
    }

    /** „<name> hat 64x Goldbarren gespendet. Danke!“, bei mehreren Sachen als Liste */
    static Component spende(String spieler, Map<Component, Integer> angenommen) {
        boolean eine = angenommen.size() == 1;
        TextComponent.Builder b = Component.text().append(praefix())
                .append(Component.text(spieler + (eine ? " hat " : " hat gespendet: "), NamedTextColor.WHITE));
        boolean erster = true;
        for (Map.Entry<Component, Integer> a : angenommen.entrySet()) {
            b.append(Component.text((erster ? "" : ", ") + a.getValue() + "x ", NamedTextColor.YELLOW))
                    .append(a.getKey().colorIfAbsent(NamedTextColor.YELLOW));
            erster = false;
        }
        return b.append(Component.text(eine ? " gespendet. Danke!" : ". Danke!", NamedTextColor.WHITE)).build();
    }

    /** Kurze Erklärung oben in /event (Pascal 04.12.): was das Event ist, wie es geht, was es gibt */
    static List<Component> erklaerung() {
        return List.of(
                Component.text("❄ Die Weihnachtsinsel: unser Server-Event", NamedTextColor.GOLD, TextDecoration.BOLD),
                Component.text("Mit euren Spenden wächst in 4 Stufen eine Weihnachtsinsel am Spawn.", NamedTextColor.WHITE),
                Component.text("So geht's: /event spenden. Angenommen wird nur, was gerade gebraucht wird, den Rest bekommst du zurück.",
                        NamedTextColor.WHITE),
                Component.text("Belohnung: nach jeder Stufe Tränke für alle (/event abholen), am Ende eine Feier und der Weihnachtsmann.",
                        NamedTextColor.GREEN));
    }

    /** Ausgabe von /event: Kopf, je Wunsch eine Zeile, Zeile zum Spenden */
    static List<Component> uebersicht(int stufe, int stufen, String name, int prozent, List<Wunsch> wuensche) {
        List<Component> zeilen = new ArrayList<>();
        zeilen.add(Component.text("❄ Weihnachtsinsel, Stufe " + stufe + "/" + stufen + ": " + name + " (" + prozent + " %)",
                NamedTextColor.GOLD));
        for (Wunsch w : wuensche) {
            boolean voll = w.fehlt() == 0;
            zeilen.add(Component.text().append(Component.text(voll ? "  ✔ " : "  • ", voll ? NamedTextColor.GREEN : NamedTextColor.DARK_GRAY))
                    .append(w.name().colorIfAbsent(voll ? NamedTextColor.GREEN : NamedTextColor.WHITE))
                    .append(Component.text(" " + w.gegeben() + "/" + w.ziel(), voll ? NamedTextColor.GREEN : NamedTextColor.WHITE))
                    .append(voll ? Component.empty() : Component.text(", fehlen " + w.fehlt(), NamedTextColor.YELLOW))
                    .build());
        }
        zeilen.add(klickbar(Component.text("» Hier klicken zum Spenden «", NamedTextColor.YELLOW, TextDecoration.BOLD)));
        return zeilen;
    }

    /** Block in der Tab-Liste (Pascal 04.12., statt der Regeln): Stand, was noch fehlt, Befehl; null vor dem Start */
    static Component tab(int stufe, int stufen, int prozent, List<Wunsch> wuensche) {
        if (stufe < 1) {
            return null;
        }
        if (stufe > stufen) {
            return Component.text("❄ Weihnachtsinsel: fertig, danke an alle!", NamedTextColor.GOLD);
        }
        TextComponent.Builder b = Component.text()
                .append(Component.text("❄ Weihnachtsinsel: Stufe " + stufe + "/" + stufen + ", " + prozent + " %", NamedTextColor.GOLD));
        List<Wunsch> offen = wuensche.stream().filter(w -> w.fehlt() > 0).toList();
        if (!offen.isEmpty()) {
            b.append(Component.newline()).append(Component.text("Es fehlen noch:", NamedTextColor.GRAY));
            for (Wunsch w : offen) {
                b.append(Component.newline()).append(Component.text(w.fehlt() + "x ", NamedTextColor.WHITE))
                        .append(w.name().colorIfAbsent(NamedTextColor.WHITE));
            }
        }
        return b.append(Component.newline())
                .append(Component.text(offen.isEmpty() ? "Details mit /event" : "Spenden mit /event", NamedTextColor.YELLOW)).build();
    }
}
