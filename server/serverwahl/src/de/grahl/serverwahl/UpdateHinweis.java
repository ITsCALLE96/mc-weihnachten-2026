package de.grahl.serverwahl;

import java.util.List;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.minimessage.MiniMessage;

import org.bukkit.NamespacedKey;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.Plugin;

/**
 * Einmaliger, privater Hinweis auf ein Update beim nächsten Beitritt (Pascal 04.12.). Gemerkt wird die gesehene Version in den Spielerdaten
 * (je UUID); ganz neue Spieler werden still abgehakt. Neues Update: in der Config version und zeilen ändern, /serverwahl reload.
 */
final class UpdateHinweis implements Listener {

    enum Aktion { NICHTS, STILL_MERKEN, SENDEN }

    /** nach so vielen Ticks, damit die Zeilen nicht in den Beitrittsmeldungen untergehen */
    private static final long VERZOEGERUNG = 100L;

    private final Plugin plugin;
    private final NamespacedKey schluessel;
    private boolean aktiv;
    private String version = "";
    private List<Component> zeilen = List.of();

    UpdateHinweis(Plugin plugin) {
        this.plugin = plugin;
        this.schluessel = new NamespacedKey(plugin, "update_hinweis");
    }

    void laden(ConfigurationSection c) {
        aktiv = c != null && c.getBoolean("aktiv", false);
        version = c == null ? "" : c.getString("version", "").trim();
        zeilen = c == null ? List.of() : zeilen(c.getStringList("zeilen"));
    }

    static List<Component> zeilen(List<String> roh) {
        return roh.stream().map(z -> MiniMessage.miniMessage().deserialize(z)).toList();
    }

    static Aktion aktion(boolean aktiv, String version, String gesehen, boolean warSchonDa) {
        if (!aktiv || version.isEmpty() || version.equals(gesehen)) {
            return Aktion.NICHTS;
        }
        return warSchonDa ? Aktion.SENDEN : Aktion.STILL_MERKEN;
    }

    @EventHandler
    public void beimBeitritt(PlayerJoinEvent e) {
        Player p = e.getPlayer();
        String gesehen = p.getPersistentDataContainer().get(schluessel, PersistentDataType.STRING);
        Aktion a = aktion(aktiv && !zeilen.isEmpty(), version, gesehen, p.hasPlayedBefore());
        if (a == Aktion.STILL_MERKEN) {
            merken(p, version);
        } else if (a == Aktion.SENDEN) {
            String v = version;
            List<Component> text = zeilen;
            // erst beim Senden merken: wer vorher wieder geht, bekommt den Hinweis beim nächsten Mal
            plugin.getServer().getScheduler().runTaskLater(plugin, () -> {
                if (p.isOnline()) {
                    text.forEach(p::sendMessage);
                    merken(p, v);
                }
            }, VERZOEGERUNG);
        }
    }

    private void merken(Player p, String v) {
        p.getPersistentDataContainer().set(schluessel, PersistentDataType.STRING, v);
    }
}
