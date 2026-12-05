package de.grahl.serverwahl;

import java.nio.ByteBuffer;
import java.util.List;
import java.util.function.ObjLongConsumer;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerChangedWorldEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerRegisterChannelEvent;
import org.bukkit.plugin.Plugin;

/**
 * Schickt Xaero's Minimap/Weltkarte eine feste Welt-ID, damit Hub und SMP hinter Velocity getrennte Karten bekommen.
 * Der Client merkt sich die ID je Welt-Objekt und vergisst sie beim Dimensionswechsel, deshalb auch nach jedem Weltwechsel.
 * Im Nether nie (auch nicht beim Beitritt): die Nether-Karten liegen bei den Spielern ohne ID, mit ID wären sie scheinbar leer.
 */
final class XaeroWeltId implements Listener {

    static final List<String> KANAELE = List.of("xaeroworldmap:main", "xaerominimap:main");
    private static final long NACH = 20L;

    private final Plugin plugin;
    private final ObjLongConsumer<Runnable> spaeter;
    /** 0 = aus */
    private int id;

    XaeroWeltId(Plugin plugin, ObjLongConsumer<Runnable> spaeter) {
        this.plugin = plugin;
        this.spaeter = spaeter;
    }

    void laden(int id) {
        this.id = id;
    }

    /** Xaero meldet seine Kanäle an (auch nach jedem Velocity-Wechsel neu) */
    @EventHandler
    public void beiKanalAnmeldung(PlayerRegisterChannelEvent e) {
        if (KANAELE.contains(e.getChannel())) {
            senden(e.getPlayer(), e.getChannel());
        }
    }

    @EventHandler
    public void beimBeitritt(PlayerJoinEvent e) {
        Player p = e.getPlayer();
        spaeter.accept(() -> anAlleKanaele(p), NACH);
    }

    /** Portal, Teleport oder Respawn in eine andere Welt: sofort, und zur Sicherheit noch einmal kurz danach */
    @EventHandler
    public void beimWeltwechsel(PlayerChangedWorldEvent e) {
        Player p = e.getPlayer();
        anAlleKanaele(p);
        spaeter.accept(() -> anAlleKanaele(p), NACH);
    }

    private void anAlleKanaele(Player p) {
        if (id == 0 || !p.isOnline()) {
            return;
        }
        KANAELE.stream().filter(k -> p.getListeningPluginChannels().contains(k)).forEach(k -> senden(p, k));
    }

    /** Paket 0 = LevelMapProperties: ein int */
    private void senden(Player p, String kanal) {
        if (id == 0 || p.getWorld().getEnvironment() == World.Environment.NETHER) {
            return;
        }
        p.sendPluginMessage(plugin, kanal, ByteBuffer.allocate(5).put((byte) 0).putInt(id).array());
    }
}
