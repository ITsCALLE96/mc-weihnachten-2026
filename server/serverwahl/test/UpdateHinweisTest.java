package de.grahl.serverwahl;

import java.io.File;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;

import org.bukkit.configuration.file.YamlConfiguration;

/** Einmaliger Update-Hinweis beim Beitritt (Pascal 04.12.). Aufruf: test/test.sh; Argument: SMP-Config aus dem Repo */
public final class UpdateHinweisTest {

    private static int fehler;

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = String.valueOf(ist).equals(String.valueOf(soll));
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    private static boolean klickt(Component c, String url) {
        ClickEvent k = c.clickEvent();
        if (k != null && k.action() == ClickEvent.Action.OPEN_URL && k.toString().contains(url)) {
            return true;
        }
        return c.children().stream().anyMatch(x -> klickt(x, url));
    }

    public static void main(String[] args) {
        pruefe("Rückkehrer, nie gesehen", UpdateHinweis.aktion(true, "1", null, true), "SENDEN");
        pruefe("Rückkehrer, ältere Version", UpdateHinweis.aktion(true, "2", "1", true), "SENDEN");
        pruefe("schon gesehen", UpdateHinweis.aktion(true, "1", "1", true), "NICHTS");
        pruefe("ganz neu: still merken", UpdateHinweis.aktion(true, "1", null, false), "STILL_MERKEN");
        pruefe("abgeschaltet", UpdateHinweis.aktion(false, "1", null, true), "NICHTS");
        pruefe("ohne Version", UpdateHinweis.aktion(true, "", null, true), "NICHTS");

        YamlConfiguration c = YamlConfiguration.loadConfiguration(new File(args[0]));
        pruefe("SMP-Config: aktiv", c.getBoolean("update-hinweis.aktiv"), true);
        pruefe("SMP-Config: Version", c.getString("update-hinweis.version"), "2026-12-04");
        var zeilen = UpdateHinweis.zeilen(c.getStringList("update-hinweis.zeilen"));
        pruefe("drei Zeilen", zeilen.size(), 3);
        String text = String.join("\n", zeilen.stream().map(z -> PlainTextComponentSerializer.plainText().serialize(z)).toList());
        pruefe("keine rohen Tags", text.contains("<"), false);
        pruefe("Thread-Name für Bedrock lesbar", text.contains("updates-und-learnings"), true);
        pruefe("Klick öffnet den Thread", zeilen.size() == 3
                && klickt(zeilen.get(1), "https://discord.com/channels/899675876298469457/1578378469983912056"), true);

        System.out.println(fehler == 0 ? "UpdateHinweis: alle Fälle bestanden" : fehler + " Fälle fehlgeschlagen");
        System.exit(fehler == 0 ? 0 : 1);
    }
}
