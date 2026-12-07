package de.grahl.serverwahl;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.Predicate;

import net.kyori.adventure.text.minimessage.MiniMessage;

import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityToggleGlideEvent;
import org.bukkit.event.player.PlayerInputEvent;
import org.bukkit.event.player.PlayerMoveEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.player.PlayerSwapHandItemsEvent;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;

/**
 * Einmal-Elytra am Spawn (Pascal 27.10.): Wer in der Zone (Kreis um die Insel, ab einer Höhe) stand und von der Insel springt, gleitet
 * im freien Fall automatisch ohne Item (Pascal 28.10., vorher Doppelsprung), F (Hand tauschen) gibt einmal Schub wie eine Feuerwerksrakete (Stufe 3, Pascal 27.10.). Nach der Landung ist sie weg,
 * Fallschaden gibt es in dem Flug keinen. Nur Überleben und Abenteuer; Ops im Kreativmodus fliegen normal.
 * <p>Beide Editionen (Pascal 07.12.): Den Schub gibt es auch per Springen im Flug. Bedrock kennt das Gleiten ohne Elytra nicht, dort
 * schwebt man mit sanftem Fall runter, bis man landet.
 */
@SuppressWarnings("deprecation") // isOnGround kommt vom Client, reicht hier (nur Flugende, kein Schutz)
final class SpawnElytra implements Listener {

    /** Sanfter Fall für Bedrock; eigene Schnittstelle, damit sich der Ablauf ohne Server testen lässt */
    interface Schwebe {
        boolean hat(Player p);

        void geben(Player p);

        void nehmen(Player p);

        /** Die Questbuch-Aufgabe „Abflug!“ erkennt nur das Gleiten, beim Schweben wird sie von hier vergeben */
        void quest(Player p);
    }

    /** endlich (3 Minuten), falls das Ende des Flugs einmal nicht ankommt; ein Flug dauert nur Sekunden */
    private static final int SCHWEBE_TICKS = 3600;

    private org.bukkit.plugin.Plugin plugin;
    private final Predicate<Player> bedrock;
    private final Schwebe schwebe;
    /** führt den Schub jeden Tick aus, bis er false liefert */
    private final Consumer<BooleanSupplier> takt;

    SpawnElytra(org.bukkit.plugin.Plugin plugin) {
        this(SpawnElytra::istBedrock, new Schwebe() {
            public boolean hat(Player p) {
                return p.hasPotionEffect(PotionEffectType.SLOW_FALLING);
            }

            public void geben(Player p) {
                p.addPotionEffect(new PotionEffect(PotionEffectType.SLOW_FALLING, SCHWEBE_TICKS, 0, false, false, true));
            }

            public void nehmen(Player p) {
                p.removePotionEffect(PotionEffectType.SLOW_FALLING);
            }

            public void quest(Player p) {
                org.bukkit.advancement.Advancement a = org.bukkit.Bukkit.getAdvancement(new org.bukkit.NamespacedKey("leitfaden", "ankommen/abflug"));
                if (a != null) {
                    p.getAdvancementProgress(a).awardCriteria("gleiten");
                }
            }
        }, schritt -> new org.bukkit.scheduler.BukkitRunnable() {
            @Override
            public void run() {
                if (!schritt.getAsBoolean()) {
                    cancel();
                }
            }
        }.runTaskTimer(plugin, 0L, 1L));
        this.plugin = plugin;
    }

    SpawnElytra(Predicate<Player> bedrock, Schwebe schwebe, Consumer<BooleanSupplier> takt) {
        this.bedrock = bedrock;
        this.schwebe = schwebe;
        this.takt = takt;
    }

    /** Floodgate fragen (kennt auch verknüpfte Konten); ohne Floodgate zählt die Form der Bedrock-UUID */
    private static boolean istBedrock(Player p) {
        try {
            Class<?> api = Class.forName("org.geysermc.floodgate.api.FloodgateApi");
            Object instanz = api.getMethod("getInstance").invoke(null);
            return (Boolean) api.getMethod("isFloodgatePlayer", UUID.class).invoke(instanz, p.getUniqueId());
        } catch (ReflectiveOperationException | RuntimeException ex) {
            return p.getUniqueId().getMostSignificantBits() == 0;
        }
    }

    private static final MiniMessage MM = MiniMessage.miniMessage();

    private boolean aktiv;
    private String welt;
    private double mitteX;
    private double mitteZ;
    private double radius;
    private int yAb;
    /** weitere Zonen (Weihnachtsinsel und Brücke, 28.10.): Kreis {mitte, radius} oder Kasten {von, bis} in x/z, je mit eigenem y-ab */
    private record Zone(double x1, double z1, double x2, double z2, double r, int yAb) {
        boolean enthaelt(double x, double y, double z) {
            if (y < yAb) {
                return false;
            }
            if (r > 0) {
                double dx = x - x1;
                double dz = z - z1;
                return dx * dx + dz * dz <= r * r;
            }
            return x >= x1 && x <= x2 && z >= z1 && z <= z2;
        }
    }
    private final java.util.List<Zone> weitere = new java.util.ArrayList<>();
    /** Dauer des Schubs in Ticks: Rakete Stufe 1/2/3 brennt ~20/30/40–51 Ticks */
    private int schubTicks;
    private String textStart;
    private String textStartBedrock;
    private String textSchub;
    /** Zustandswechsel ins Server-Log (Fehlersuche) */
    private boolean debug;

    /** im Gleitflug der Spawn-Elytra */
    private final Set<UUID> fliegend = new HashSet<>();
    /** hat den sanften Fall von uns bekommen (ein eigener Trank bleibt unberührt) */
    private final Set<UUID> geschenkt = new HashSet<>();
    /** Schub in diesem Flug schon verbraucht */
    private final Set<UUID> geschoben = new HashSet<>();
    /** stand in der Zone auf dem Boden: der nächste freie Fall startet den Gleitflug */
    private final Set<UUID> bereit = new HashSet<>();
    /** Fallhöhe in Blöcken, ab der der Gleitflug startet */
    private double fallAb;
    /** so viele Blöcke unter dem Spieler müssen frei sein */
    private int bodenFrei;
    /** Landezeitpunkt: Fallschaden kommt oft erst nach der Bewegung, die den Flug beendet */
    private final java.util.Map<UUID, Long> gelandet = new java.util.HashMap<>();

    void laden(ConfigurationSection c) {
        aktiv = c != null && c.getBoolean("aktiv", false);
        if (!aktiv) {
            return;
        }
        welt = c.getString("welt", "world");
        String[] m = c.getString("mitte", "0 0").trim().split("[\\s,]+");
        mitteX = Double.parseDouble(m[0]) + 0.5;
        mitteZ = Double.parseDouble(m[m.length - 1]) + 0.5;
        radius = c.getDouble("radius", 28);
        yAb = c.getInt("y-ab", 0);
        weitere.clear();
        for (java.util.Map<?, ?> z : c.getMapList("weitere-zonen")) {
            int y = z.get("y-ab") == null ? yAb : Integer.parseInt(String.valueOf(z.get("y-ab")));
            if (z.get("mitte") != null) {
                String[] mz = String.valueOf(z.get("mitte")).trim().split("[\\s,]+");
                weitere.add(new Zone(Double.parseDouble(mz[0]) + 0.5, Double.parseDouble(mz[mz.length - 1]) + 0.5, 0, 0,
                        Double.parseDouble(String.valueOf(z.get("radius"))), y));
            } else {
                String[] a = String.valueOf(z.get("von")).trim().split("[\\s,]+");
                String[] b = String.valueOf(z.get("bis")).trim().split("[\\s,]+");
                double ax = Double.parseDouble(a[0]), az = Double.parseDouble(a[a.length - 1]);
                double bx = Double.parseDouble(b[0]), bz = Double.parseDouble(b[b.length - 1]);
                weitere.add(new Zone(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx) + 1, Math.max(az, bz) + 1, 0, y));
            }
        }
        schubTicks = c.getInt("schub-ticks", 45);
        fallAb = c.getDouble("fall-ab", 2.5);
        bodenFrei = c.getInt("boden-frei", 4);
        textStart = c.getString("text-start", "<gold>Gleiten! <gray>[F] oder Springen für einen Schub");
        textStartBedrock = c.getString("text-start-bedrock", "<gold>Schweben! <gray>Springen für einen Schub");
        textSchub = c.getString("text-schub", "<gold>Schub!");
        debug = c.getBoolean("debug", false);
    }

    private void log(Player p, String was) {
        if (debug) {
            Location l = p.getLocation();
            plugin.getLogger().info("[Elytra] " + p.getName() + " " + was + String.format(" bei %.1f/%.1f/%.1f, Modus %s, Boden %s, allowFlight %s",
                    l.getX(), l.getY(), l.getZ(), p.getGameMode(), p.isOnGround(), p.getAllowFlight()));
        }
    }

    private boolean inZone(Location l) {
        if (l.getWorld() == null || !l.getWorld().getName().equals(welt)) {
            return false;
        }
        for (Zone z : weitere) {
            if (z.enthaelt(l.getX(), l.getY(), l.getZ())) {
                return true;
            }
        }
        if (l.getY() < yAb) {
            return false;
        }
        double dx = l.getX() - mitteX;
        double dz = l.getZ() - mitteZ;
        return dx * dx + dz * dz <= radius * radius;
    }

    private static boolean ueberleben(Player p) {
        return p.getGameMode() == GameMode.SURVIVAL || p.getGameMode() == GameMode.ADVENTURE;
    }

    @EventHandler(ignoreCancelled = true)
    public void beiBewegung(PlayerMoveEvent e) {
        if (!aktiv) {
            return;
        }
        Player p = e.getPlayer();
        UUID id = p.getUniqueId();
        if (fliegend.contains(id)) {
            // Landung (oder Wasser) beendet den Flug
            if (p.isOnGround() || p.isInWater()) {
                beenden(p);
            }
            return;
        }
        if (!ueberleben(p)) {
            bereit.remove(id);
            return;
        }
        // Wer in der Zone auf dem Boden stand, ist bereit; Landung außerhalb der Zone nimmt das wieder weg
        if (p.isOnGround()) {
            if (inZone(e.getTo())) {
                if (bereit.add(id)) {
                    log(p, "bereit (Zone)");
                }
            } else if (bereit.remove(id)) {
                log(p, "nicht mehr bereit (außerhalb gelandet)");
            }
            return;
        }
        // Automatisch gleiten (Pascal 28.10.): im freien Fall von der Insel, ohne Tastendruck. Kleine Stufen und Sprünge auf der
        // Insel lösen nicht aus: erst ab fall-ab Blöcken Fallhöhe und nur ohne Boden in den nächsten boden-frei Blöcken darunter
        if (bereit.contains(id) && e.getTo().getY() < e.getFrom().getY() && p.getFallDistance() >= fallAb && !p.isInWater()
                && keinBodenDarunter(e.getTo())) {
            starten(p);
        }
    }

    private boolean keinBodenDarunter(Location l) {
        org.bukkit.block.Block b = l.getBlock();
        for (int i = 1; i <= bodenFrei; i++) {
            if (!b.getRelative(0, -i, 0).isPassable()) {
                return false;
            }
        }
        return true;
    }

    void starten(Player p) {
        UUID id = p.getUniqueId();
        bereit.remove(id);
        fliegend.add(id);
        if (bedrock.test(p)) {
            if (!schwebe.hat(p)) {
                geschenkt.add(id);
                schwebe.geben(p);
            }
            schwebe.quest(p);
            p.sendActionBar(MM.deserialize(textStartBedrock));
            log(p, "Schwebeflug gestartet (Bedrock)");
            return;
        }
        p.setGliding(true);
        p.sendActionBar(MM.deserialize(textStart));
        log(p, "Gleitflug gestartet (gliding " + p.isGliding() + ")");
    }

    /** Ohne Elytra beendet der Server das Gleiten jeden Tick, das halten wir auf */
    @EventHandler(ignoreCancelled = true)
    public void beimGleitEnde(EntityToggleGlideEvent e) {
        if (!e.isGliding() && e.getEntity() instanceof Player p && fliegend.contains(p.getUniqueId()) && !p.isOnGround()) {
            e.setCancelled(true);
        }
    }

    /** Java: F (Hand tauschen) */
    @EventHandler(ignoreCancelled = true)
    public void beimSchub(PlayerSwapHandItemsEvent e) {
        Player p = e.getPlayer();
        UUID id = p.getUniqueId();
        if (!fliegend.contains(id) || geschoben.contains(id) || !p.isGliding()) {
            return;
        }
        e.setCancelled(true);
        schieben(p);
    }

    /** Beide Editionen: Springen im Flug. Nur frisch gedrückt, die vom Absprung noch gehaltene Taste zählt nicht */
    @EventHandler
    public void beimSpringen(PlayerInputEvent e) {
        Player p = e.getPlayer();
        UUID id = p.getUniqueId();
        // während des Ereignisses ist getCurrentInput noch der Stand davor
        if (!fliegend.contains(id) || geschoben.contains(id) || !e.getInput().isJump() || p.getCurrentInput().isJump()) {
            return;
        }
        if (!bedrock.test(p) && !p.isGliding()) {
            return;
        }
        schieben(p);
    }

    private void schieben(Player p) {
        UUID id = p.getUniqueId();
        boolean schwebend = bedrock.test(p);
        geschoben.add(id);
        p.sendActionBar(MM.deserialize(textSchub));
        log(p, "Schub");
        // wie FireworkRocketEntity beim Gleiten: jeden Tick v += d·0,1 + (d·1,5 − v)·0,5, solange die Rakete brennt
        int[] rest = {schubTicks};
        takt.accept(() -> {
            if (rest[0]-- <= 0 || !p.isOnline() || !fliegend.contains(id) || !schwebend && !p.isGliding()) {
                return false;
            }
            org.bukkit.util.Vector d = p.getLocation().getDirection();
            org.bukkit.util.Vector v = p.getVelocity();
            p.setVelocity(v.add(d.clone().multiply(0.1).add(d.multiply(1.5).subtract(v).multiply(0.5))));
            return true;
        });
    }

    @EventHandler(ignoreCancelled = true)
    public void beimFallschaden(EntityDamageEvent e) {
        if (e.getCause() != EntityDamageEvent.DamageCause.FALL || !(e.getEntity() instanceof Player p)) {
            return;
        }
        Long zeit = gelandet.remove(p.getUniqueId());
        if (fliegend.contains(p.getUniqueId()) || (zeit != null && System.currentTimeMillis() - zeit < 1500)) {
            e.setCancelled(true);
            beenden(p);
        }
    }

    @EventHandler
    public void beimVerlassen(PlayerQuitEvent e) {
        UUID id = e.getPlayer().getUniqueId();
        sanftenFallNehmen(e.getPlayer());
        bereit.remove(id);
        fliegend.remove(id);
        geschoben.remove(id);
        gelandet.remove(id);
    }

    /** Survival-Spieler darf nie fliegen: allowFlight aus der früheren Doppelsprung-Version (Spielerdaten) beim Betreten aufräumen */
    @EventHandler
    public void beimBeitritt(org.bukkit.event.player.PlayerJoinEvent e) {
        Player p = e.getPlayer();
        if (aktiv && ueberleben(p) && p.getAllowFlight()) {
            p.setAllowFlight(false);
            log(p, "allowFlight aus den Spielerdaten entfernt");
        } else if (aktiv) {
            log(p, "beigetreten");
        }
    }

    private void sanftenFallNehmen(Player p) {
        if (geschenkt.remove(p.getUniqueId())) {
            schwebe.nehmen(p);
        }
    }

    void beenden(Player p) {
        log(p, "Flug beendet");
        if (fliegend.remove(p.getUniqueId())) {
            gelandet.put(p.getUniqueId(), System.currentTimeMillis());
        }
        geschoben.remove(p.getUniqueId());
        sanftenFallNehmen(p);
        p.setGliding(false);
    }
}
