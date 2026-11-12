package de.grahl.serverwahl;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;

/** Test für TabAnzeige (Pascal 12.11.): Platzhalter &lt;tps&gt;/&lt;mspt&gt;/&lt;server&gt;, Farben, Erkennung. Aufruf: test/test.sh (nach build.sh) */
public final class TabAnzeigeTest {

    private static int fehler;

    private static void pruefe(String fall, boolean ok) {
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK    " : "FEHLER") + " " + fall);
    }

    private static String plain(Component c) {
        return PlainTextComponentSerializer.plainText().serialize(c);
    }

    public static void main(String[] args) {
        Component c = TabAnzeige.rendern("<gray>TPS <tps> · <mspt> ms · <server>", 20.3, 2.84, "Hub");
        pruefe("Text", plain(c).equals("TPS 20.0 · 2.8 ms · Hub"));
        pruefe("Kein Rohtext", !plain(c).contains("<"));
        pruefe("TPS-Farbe grün", TabAnzeige.tpsFarbe(19.5) == NamedTextColor.GREEN);
        pruefe("TPS-Farbe gelb", TabAnzeige.tpsFarbe(18.0) == NamedTextColor.YELLOW);
        pruefe("TPS-Farbe rot", TabAnzeige.tpsFarbe(17.9) == NamedTextColor.RED);
        pruefe("MSPT-Farbe grün", TabAnzeige.msptFarbe(34.9) == NamedTextColor.GREEN);
        pruefe("MSPT-Farbe gelb", TabAnzeige.msptFarbe(49.9) == NamedTextColor.YELLOW);
        pruefe("MSPT-Farbe rot", TabAnzeige.msptFarbe(50) == NamedTextColor.RED);
        Component rot = TabAnzeige.rendern("<tps>", 12.0, 80, "x");
        pruefe("Wert eingefärbt", rot.children().isEmpty() ? NamedTextColor.RED.equals(rot.color()) : NamedTextColor.RED.equals(rot.children().get(0).color()));
        pruefe("Dezimalpunkt", TabAnzeige.tpsText(19.95).equals("20.0") || TabAnzeige.tpsText(19.95).equals("19.9"));
        pruefe("Kommazahl ohne Locale-Einfluss", TabAnzeige.msptText(2.0).equals("2.0"));
        pruefe("Server-Name wird nicht als MiniMessage gelesen", plain(TabAnzeige.rendern("<server>", 20, 1, "<red>X")).equals("<red>X"));
        pruefe("erkennt Platzhalter", TabAnzeige.hatPlatzhalter("a <tps> b") && TabAnzeige.hatPlatzhalter("<mspt>") && TabAnzeige.hatPlatzhalter("<server>"));
        pruefe("fester Text ohne", !TabAnzeige.hatPlatzhalter("<gold>Regeln") && !TabAnzeige.hatPlatzhalter(null));
        System.out.println(fehler == 0 ? "TabAnzeige: alles OK" : "TabAnzeige: " + fehler + " Fehler");
        if (fehler > 0) {
            System.exit(1);
        }
    }
}
