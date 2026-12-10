package de.grahl.serverwahl;

import java.io.File;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerChangedWorldEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.scheduler.BukkitTask;

/**
 * /sethome, /home, /spawn (Pascal 30.11.): ein Home je Spieler, 5 s stillstehen (Abbruch bei Bewegung oder Schaden), Abklingzeiten
 * home 10 min, spawn 30 min, sethome 30 min, nicht am Spawn setzbar, gratis. Seit 10.12. gehen /home und /spawn aus jeder Dimension,
 * /sethome nur in der Oberwelt; die Ziele liegen immer in der Oberwelt. Die Abklingzeit beginnt erst nach einem geglückten Teleport. Config {@code teleport:}, nur auf dem SMP aktiv. Daten in plugins/Serverwahl/homes.yml.
 */
final class Teleport implements CommandExecutor, Listener {

    private static final String SETHOME = "sethome";
    private static final String HOME = "home";
    private static final String SPAWN = "spawn";

    private final JavaPlugin plugin;
    private TeleportSpeicher speicher;
    private boolean aktiv;
    private int aufwaermSekunden;
    private int spawnAbstand;
    private long homeAbklingzeit;
    private long spawnAbklingzeit;
    private long sethomeAbklingzeit;

    private record Lauf(Location start, BukkitTask task) {
    }

    private final Map<UUID, Lauf> laufend = new HashMap<>();

    Teleport(JavaPlugin plugin) {
        this.plugin = plugin;
    }

    void laden(ConfigurationSection c) {
        aktiv = c != null && c.getBoolean("aktiv", false);
        aufwaermSekunden = c == null ? 5 : Math.max(0, c.getInt("aufwaermzeit-sekunden", 5));
        spawnAbstand = c == null ? 150 : Math.max(0, c.getInt("sethome-spawn-abstand", 150));
        homeAbklingzeit = minuten(c, "home-abklingzeit-minuten", 10);
        spawnAbklingzeit = minuten(c, "spawn-abklingzeit-minuten", 30);
        sethomeAbklingzeit = minuten(c, "sethome-abklingzeit-minuten", 30);
        speicher = new TeleportSpeicher(new File(plugin.getDataFolder(), "homes.yml"));
        if (speicher.defekt()) {
            plugin.getLogger().severe("Teleport: homes.yml ist unlesbar, /sethome speichert nichts, bis die Datei repariert ist");
        }
        if (aktiv) {
            plugin.getLogger().info("Teleport: /sethome, /home, /spawn aktiv (" + aufwaermSekunden + " s Aufwärmzeit)");
        }
    }

    private static long minuten(ConfigurationSection c, String schluessel, int standard) {
        return (c == null ? standard : Math.max(0, c.getInt(schluessel, standard))) * 60_000L;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player p)) {
            sender.sendMessage(Component.text("Nur im Spiel.", NamedTextColor.RED));
            return true;
        }
        if (!aktiv) {
            rot(p, "Diesen Befehl gibt es nur im SMP.");
            return true;
        }
        if (!TeleportRegeln.startErlaubt(command.getName(), p.getWorld().getEnvironment() == World.Environment.NORMAL)) {
            rot(p, "Ein Home kannst du nur in der Oberwelt setzen.");
            return true;
        }
        switch (command.getName()) {
            case SETHOME -> sethome(p);
            case HOME -> home(p);
            case SPAWN -> spawn(p);
            default -> {
                return false;
            }
        }
        return true;
    }

    private void sethome(Player p) {
        Location l = p.getLocation();
        Location spawn = p.getWorld().getSpawnLocation();
        if (TeleportRegeln.zuNahAmSpawn(l.getX(), l.getZ(), spawn.getX(), spawn.getZ(), spawnAbstand)) {
            rot(p, "So nah am Spawn kannst du kein Home setzen (mindestens " + spawnAbstand + " Blöcke Abstand).");
            return;
        }
        if (p.isInsideVehicle() || p.isGliding() || !sicher(l)) {
            rot(p, "Stell dich dafür sicher auf den Boden.");
            return;
        }
        if (!frei(p, SETHOME, sethomeAbklingzeit, "Dein Home kannst du erst in %s neu setzen.")) {
            return;
        }
        boolean ok = speicher.homeSetzen(p.getUniqueId(),
                new TeleportSpeicher.Ort(l.getWorld().getName(), l.getX(), l.getY(), l.getZ(), l.getYaw(), l.getPitch()));
        if (!ok) {
            rot(p, "Dein Home konnte nicht gespeichert werden. Bitte sag einem Admin Bescheid.");
            return;
        }
        speicher.benutzt(p.getUniqueId(), SETHOME, System.currentTimeMillis());
        gruen(p, "Home gesetzt. Mit /home kommst du hierher zurück.");
    }

    private void home(Player p) {
        TeleportSpeicher.Ort o = speicher.home(p.getUniqueId());
        if (o == null) {
            rot(p, "Du hast noch kein Home. Stell dich an deine Basis und gib /sethome ein.");
            return;
        }
        World welt = Bukkit.getWorld(o.welt());
        if (welt == null || welt.getEnvironment() != World.Environment.NORMAL) {
            rot(p, "Dein Home liegt nicht in der Oberwelt. Setz es mit /sethome neu.");
            return;
        }
        starten(p, HOME, homeAbklingzeit, new Location(welt, o.x(), o.y(), o.z(), o.yaw(), o.pitch()),
                "An deinem Home ist es nicht sicher (zugebaut, kein Boden oder Lava). Teleport abgebrochen.");
    }

    private void spawn(Player p) {
        World welt = Bukkit.getWorlds().getFirst();
        Location ziel = welt.getSpawnLocation().toBlockLocation().add(0.5, 0, 0.5);
        starten(p, SPAWN, spawnAbklingzeit, ziel, "Am Spawn ist es gerade nicht sicher. Sag bitte einem Admin Bescheid.");
    }

    private void starten(Player p, String befehl, long abklingzeit, Location ziel, String unsicher) {
        if (laufend.containsKey(p.getUniqueId())) {
            rot(p, "Es läuft schon ein Teleport.");
            return;
        }
        if (p.isInsideVehicle()) {
            rot(p, "Steig zuerst ab.");
            return;
        }
        if (!frei(p, befehl, abklingzeit, "/" + befehl + " geht erst wieder in %s.")) {
            return;
        }
        UUID id = p.getUniqueId();
        int[] rest = {aufwaermSekunden};
        if (rest[0] > 0) {
            p.sendMessage(Component.text("Teleport in " + rest[0] + " Sekunden. Bleib stehen.", NamedTextColor.GOLD));
        }
        // Läuft jede Viertelsekunde: Bewegung prüfen, jede volle Sekunde herunterzählen
        int[] takt = {0};
        BukkitTask task = Bukkit.getScheduler().runTaskTimer(plugin, () -> {
            Lauf lauf = laufend.get(id);
            if (lauf == null) {
                return;
            }
            Location jetzt = p.getLocation();
            Location start = lauf.start();
            if (p.isInsideVehicle() || !jetzt.getWorld().equals(start.getWorld())
                    || TeleportRegeln.bewegt(start.getX(), start.getY(), start.getZ(), jetzt.getX(), jetzt.getY(), jetzt.getZ())) {
                abbrechen(p, "Du hast dich bewegt. Teleport abgebrochen.");
                return;
            }
            if (rest[0] > 0) {
                if (takt[0]++ % 4 == 0) {
                    p.sendActionBar(Component.text("Teleport in " + rest[0] + " …", NamedTextColor.GOLD));
                }
                if (takt[0] % 4 == 0) {
                    rest[0]--;
                }
                return;
            }
            beenden(id);
            ausfuehren(p, start.getWorld(), befehl, ziel, unsicher);
        }, 0L, 5L);
        laufend.put(id, new Lauf(p.getLocation(), task));
    }

    private void ausfuehren(Player p, World startWelt, String befehl, Location ziel, String unsicher) {
        // Das Ziel kann in einer anderen Welt liegen als der Spieler: Chunk dort erst laden, dann prüfen und teleportieren
        CompletableFuture<org.bukkit.Chunk> geladen = ziel.getWorld().getChunkAtAsync(ziel);
        geladen.thenAccept(chunk -> Bukkit.getScheduler().runTask(plugin, () -> {
            // Wer während des Ladens die Welt gewechselt hat (Portal), wird nicht mehr teleportiert
            if (!p.isOnline() || p.isDead() || !p.getWorld().equals(startWelt)) {
                return;
            }
            // Am Weltspawn darf bis zu 5 Blöcke höher gelandet werden (dort kann etwas stehen), beim Home nicht
            Location stand = standplatz(ziel, befehl.equals(SPAWN) ? 5 : 0);
            if (stand == null) {
                rot(p, unsicher);
                return;
            }
            p.setFallDistance(0);
            p.teleportAsync(stand).thenAccept(ok -> Bukkit.getScheduler().runTask(plugin, () -> {
                if (ok) {
                    speicher.benutzt(p.getUniqueId(), befehl, System.currentTimeMillis());
                    p.sendActionBar(Component.text(befehl.equals(HOME) ? "Willkommen zu Hause!" : "Willkommen am Spawn!", NamedTextColor.GREEN));
                } else {
                    rot(p, "Der Teleport hat nicht geklappt. Versuch es noch einmal.");
                }
            }));
        }));
    }

    private boolean frei(Player p, String befehl, long abklingzeit, String meldung) {
        long rest = TeleportRegeln.rest(speicher.zuletzt(p.getUniqueId(), befehl), abklingzeit, System.currentTimeMillis());
        if (rest > 0) {
            rot(p, String.format(meldung, TeleportRegeln.zeitText(rest)));
            return false;
        }
        return true;
    }

    /** Erster sicherer Standplatz am Ziel oder bis zu {@code hoeher} Blöcke darüber; null = keiner. */
    private static Location standplatz(Location ziel, int hoeher) {
        for (int i = 0; i <= hoeher; i++) {
            Location stand = ziel.clone().add(0, i, 0);
            Block fuss = stand.getBlock();
            stand.setY(TeleportRegeln.standhoehe(stand.getY(), oberkante(fuss), fuss.isPassable()));
            if (sicher(stand)) {
                return stand;
            }
        }
        return null;
    }

    private static boolean sicher(Location l) {
        Block fuss = l.getBlock();
        Block kopf = fuss.getRelative(0, 1, 0);
        Block darunter = fuss.getRelative(0, -1, 0);
        // Auf Stufen, Teppich, Schneelagen oder Pfaden steht man im selben Block: dann trägt der Fußblock selbst
        boolean aufTeilblock = !fuss.isPassable() && oberkante(fuss) <= l.getY() + 0.01;
        return TeleportRegeln.sicher(aufTeilblock || darunter.getType().isSolid(), aufTeilblock || fuss.isPassable(), kopf.isPassable(),
                gefahr(fuss.getType()) || gefahr(darunter.getType()) && !aufTeilblock, gefahr(kopf.getType()),
                fuss.getType() == Material.WATER);
    }

    /** Oberkante der Kollisionsform (worauf man steht). Der sichtbare Umriss ist z. B. bei Schneelagen höher. */
    private static double oberkante(Block b) {
        double hoehe = 0;
        for (org.bukkit.util.BoundingBox kasten : b.getCollisionShape().getBoundingBoxes()) {
            hoehe = Math.max(hoehe, kasten.getMaxY());
        }
        return b.getY() + hoehe;
    }

    private static boolean gefahr(Material m) {
        return switch (m) {
            case LAVA, FIRE, SOUL_FIRE, POWDER_SNOW, CACTUS, SWEET_BERRY_BUSH, CAMPFIRE, SOUL_CAMPFIRE, MAGMA_BLOCK, WITHER_ROSE -> true;
            default -> false;
        };
    }

    private void beenden(UUID id) {
        Lauf lauf = laufend.remove(id);
        if (lauf != null) {
            lauf.task().cancel();
        }
    }

    private void abbrechen(Player p, String grund) {
        beenden(p.getUniqueId());
        p.sendActionBar(Component.empty());
        rot(p, grund);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void beimSchaden(EntityDamageEvent e) {
        if (e.getEntity() instanceof Player p && laufend.containsKey(p.getUniqueId())) {
            abbrechen(p, "Du hast Schaden genommen. Teleport abgebrochen.");
        }
    }

    @EventHandler
    public void beimTod(PlayerDeathEvent e) {
        beenden(e.getEntity().getUniqueId());
    }

    @EventHandler
    public void beimWeltwechsel(PlayerChangedWorldEvent e) {
        beenden(e.getPlayer().getUniqueId());
    }

    @EventHandler
    public void beimVerlassen(PlayerQuitEvent e) {
        beenden(e.getPlayer().getUniqueId());
    }

    private static void rot(Player p, String text) {
        p.sendMessage(Component.text(text, NamedTextColor.RED));
    }

    private static void gruen(Player p, String text) {
        p.sendMessage(Component.text(text, NamedTextColor.GREEN));
    }
}
