package de.grahl.serverwahl;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.logging.Logger;

import net.kyori.adventure.text.minimessage.MiniMessage;

import org.bukkit.GameMode;
import org.bukkit.World;
import org.bukkit.attribute.AttributeInstance;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.EnderDragon;
import org.bukkit.entity.Player;

/**
 * Der Enderdrache wächst mit der Spielerzahl (Pascal 07.12.): 200 Lebenspunkte + 100 je weiterem Spieler im End, ohne Obergrenze.
 * Der Wert steigt mit, wenn weitere dazukommen, und sinkt nie; die aktuelle Gesundheit wird anteilig mitgenommen.
 * Gemerkt wird der Wert am Drachen selbst (Grundwert des Attributs, übersteht Neustarts); ein wiederbelebter Drache ist neu und
 * wird neu gezählt. Die Bossleiste rechnet der Server selbst als Gesundheit durch Maximum.
 * <p>Achtung: spigot.yml deckelt {@code settings.attribute.maxHealth.max} (Standard 1024, reicht nur bis 9 Spieler).
 */
final class DrachenStaerke {

    private static final MiniMessage MM = MiniMessage.miniMessage();
    /** so viele Takte (Sekunden) ohne Zuwachs, dann kommt eine Meldung: sonst gäbe es beim Ansturm eine je Spieler */
    private static final int RUHE = 8;

    private final Logger log;
    private final Function<EnderDragon, AttributeInstance> lebenspunkte;

    private boolean aktiv;
    private double basis;
    private double jeSpieler;
    private String text;
    private boolean gedeckelt;

    /** je End-Welt: offene Meldung mit neuem Wert und Takten seit dem letzten Zuwachs */
    private final Map<UUID, double[]> offen = new HashMap<>();

    DrachenStaerke(Logger log, Function<EnderDragon, AttributeInstance> lebenspunkte) {
        this.log = log;
        this.lebenspunkte = lebenspunkte;
    }

    void laden(ConfigurationSection c) {
        aktiv = c != null && c.getBoolean("aktiv", false);
        basis = c == null ? 200 : c.getDouble("basis", 200);
        jeSpieler = c == null ? 100 : c.getDouble("je-spieler", 100);
        text = c == null ? "" : c.getString("text", "<light_purple>Der Drache wird stärker: <white><leben></white> Lebenspunkte");
        offen.clear();
    }

    /** Einmal je Sekunde; deckt Kampfbeginn, Wiederbelebung und Nachzügler gleichermaßen ab */
    void takt(Iterable<World> welten) {
        if (!aktiv) {
            return;
        }
        for (World w : welten) {
            if (w.getEnvironment() != World.Environment.THE_END) {
                continue;
            }
            long spieler = w.getPlayers().stream().filter(p -> p.getGameMode() != GameMode.SPECTATOR).count();
            Double neu = null;
            if (spieler > 0) {
                double ziel = basis + jeSpieler * (spieler - 1);
                for (EnderDragon d : w.getEntitiesByClass(EnderDragon.class)) {
                    Double m = staerken(d, ziel);
                    if (m != null) {
                        neu = m;
                        log.info("Drache: " + Math.round(m) + " Lebenspunkte (" + spieler + " Spieler in " + w.getName() + ")");
                    }
                }
            }
            melden(w, neu);
        }
    }

    /** @return neues Maximum, wenn der Drache stärker wurde, sonst null */
    private Double staerken(EnderDragon d, double ziel) {
        if (d.isDead() || d.getHealth() <= 0 || d.getPhase() == EnderDragon.Phase.DYING) {
            return null;
        }
        AttributeInstance a = lebenspunkte.apply(d);
        if (a == null || ziel <= a.getBaseValue()) {
            return null;
        }
        double vorher = a.getValue();
        double anteil = d.getHealth() / vorher;
        a.setBaseValue(ziel);
        double nachher = a.getValue();
        if (nachher < ziel && !gedeckelt) {
            gedeckelt = true;
            log.warning("Drache: spigot.yml deckelt die Lebenspunkte bei " + Math.round(nachher)
                    + " (settings.attribute.maxHealth.max anheben)");
        }
        d.setHealth(Math.min(nachher, anteil * nachher));
        return nachher > vorher ? nachher : null;
    }

    private void melden(World w, Double neu) {
        if (neu != null) {
            offen.put(w.getUID(), new double[] {neu, 0});
            return;
        }
        double[] o = offen.get(w.getUID());
        if (o == null || ++o[1] < RUHE) {
            return;
        }
        offen.remove(w.getUID());
        if (!text.isBlank()) {
            for (Player p : w.getPlayers()) {
                p.sendMessage(MM.deserialize(text.replace("<leben>", String.valueOf(Math.round(o[0])))));
            }
        }
    }
}
