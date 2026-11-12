package de.grahl.serverwahl;

import java.util.Locale;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
import net.kyori.adventure.text.minimessage.MiniMessage;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import net.kyori.adventure.text.minimessage.tag.resolver.TagResolver;

/**
 * Platzhalter im Tab-Kopf/-Fuß (Pascal 12.11.): &lt;tps&gt; (1 min, max. 20.0), &lt;mspt&gt; (ms pro Tick) und &lt;server&gt; (Anzeigename),
 * eingefärbt nach Wert. Reine Funktionen, damit der Test ohne Server auskommt.
 */
final class TabAnzeige {

    private static final MiniMessage MM = MiniMessage.miniMessage();

    private TabAnzeige() {
    }

    static TextColor tpsFarbe(double tps) {
        return tps >= 19.5 ? NamedTextColor.GREEN : tps >= 18 ? NamedTextColor.YELLOW : NamedTextColor.RED;
    }

    static TextColor msptFarbe(double mspt) {
        return mspt < 35 ? NamedTextColor.GREEN : mspt < 50 ? NamedTextColor.YELLOW : NamedTextColor.RED;
    }

    static String tpsText(double tps) {
        return String.format(Locale.ROOT, "%.1f", Math.min(tps, 20.0));
    }

    static String msptText(double mspt) {
        return String.format(Locale.ROOT, "%.1f", mspt);
    }

    static TagResolver platzhalter(double tps, double mspt, String server) {
        return TagResolver.resolver(
                Placeholder.component("tps", Component.text(tpsText(tps), tpsFarbe(tps))),
                Placeholder.component("mspt", Component.text(msptText(mspt), msptFarbe(mspt))),
                Placeholder.unparsed("server", server));
    }

    static boolean hatPlatzhalter(String vorlage) {
        return vorlage != null && (vorlage.contains("<tps>") || vorlage.contains("<mspt>") || vorlage.contains("<server>"));
    }

    static Component rendern(String vorlage, double tps, double mspt, String server) {
        return MM.deserialize(vorlage, platzhalter(tps, mspt, server));
    }
}
