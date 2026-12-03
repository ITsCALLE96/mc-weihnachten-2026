package de.grahl.serverwahl;

import java.util.function.Function;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.Bukkit;
import org.bukkit.GameMode;
import org.bukkit.GameRule;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerBedEnterEvent;
import org.bukkit.event.player.PlayerBedLeaveEvent;
import org.bukkit.event.world.TimeSkipEvent;
import org.bukkit.plugin.Plugin;

/**
 * Schlafanzeige im Chat (Spielerwunsch, Pascal 03.12.): wer im Bett liegt und wie viele für die übersprungene Nacht nötig sind, an alle in der
 * Oberwelt. Zählt wie Vanilla (players_sleeping_percentage, ohne Zuschauer). Wer allein ist, bekommt keine Meldung.
 * Abschaltbar mit {@code schlaf-meldung.aktiv: false}.
 */
final class SchlafMeldung implements Listener {

    private final Plugin plugin;
    private final Function<Player, String> anzeige;
    private boolean aktiv = true;
    /** Tick, in dem die Nacht übersprungen wurde: Das gemeinsame Aufstehen danach wird nicht einzeln gemeldet */
    private int uebersprungenTick = -100;

    SchlafMeldung(Plugin plugin, Function<Player, String> anzeige) {
        this.plugin = plugin;
        this.anzeige = anzeige;
    }

    void laden(boolean aktiv) {
        this.aktiv = aktiv;
    }

    /** so viele Schläfer braucht Vanilla */
    static int noetig(int zaehlende, int prozent) {
        return Math.max(1, (int) Math.ceil(zaehlende * prozent / 100.0));
    }

    static Component hinlegen(String name, int schlafende, int noetig, int zaehlende) {
        return meldung(name + " liegt im Bett (" + schlafende + "/" + noetig + ")", zaehlende);
    }

    static Component aufstehen(String name, int schlafende, int noetig, int zaehlende) {
        return meldung(name + " ist aufgestanden (" + schlafende + "/" + noetig + ")", zaehlende);
    }

    static Component uebersprungen(int zaehlende) {
        return meldung("Die Nacht wurde übersprungen. Guten Morgen!", zaehlende);
    }

    private static Component meldung(String text, int zaehlende) {
        return zaehlende <= 1 ? null : Component.text(text, NamedTextColor.GRAY);
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void beimHinlegen(PlayerBedEnterEvent e) {
        naechsterTick(e.getPlayer(), true);
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void beimAufstehen(PlayerBedLeaveEvent e) {
        if (Bukkit.getCurrentTick() - uebersprungenTick > 2) {
            naechsterTick(e.getPlayer(), false);
        }
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void beimUeberspringen(TimeSkipEvent e) {
        if (!aktiv || e.getSkipReason() != TimeSkipEvent.SkipReason.NIGHT_SKIP) {
            return;
        }
        uebersprungenTick = Bukkit.getCurrentTick();
        senden(e.getWorld(), uebersprungen(zaehlende(e.getWorld())));
    }

    /** erst einen Tick später zeigt isSleeping, ob das Hinlegen geklappt hat */
    private void naechsterTick(Player p, boolean hingelegt) {
        if (!aktiv || p.getWorld().getEnvironment() != World.Environment.NORMAL) {
            return;
        }
        Bukkit.getScheduler().runTask(plugin, () -> {
            if (!p.isOnline() || p.isSleeping() != hingelegt || Bukkit.getCurrentTick() - uebersprungenTick <= 2) {
                return;
            }
            World w = p.getWorld();
            int zaehlende = zaehlende(w);
            int schlafende = (int) w.getPlayers().stream().filter(x -> zaehlt(x) && x.isSleeping()).count();
            Integer prozent = w.getGameRuleValue(GameRule.PLAYERS_SLEEPING_PERCENTAGE);
            int noetig = noetig(zaehlende, prozent == null ? 100 : prozent);
            String name = anzeige.apply(p);
            senden(w, hingelegt ? hinlegen(name, schlafende, noetig, zaehlende) : aufstehen(name, schlafende, noetig, zaehlende));
        });
    }

    private static boolean zaehlt(Player p) {
        return p.getGameMode() != GameMode.SPECTATOR && !p.isSleepingIgnored();
    }

    private static int zaehlende(World w) {
        return (int) w.getPlayers().stream().filter(SchlafMeldung::zaehlt).count();
    }

    private static void senden(World w, Component c) {
        if (c != null) {
            w.getPlayers().forEach(x -> x.sendMessage(c));
        }
    }
}
