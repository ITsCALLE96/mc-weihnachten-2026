package de.grahl.serverwahl;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;

import org.bukkit.Bukkit;
import org.bukkit.Color;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.NamespacedKey;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.World;
import org.bukkit.block.Block;
import org.bukkit.block.BlockFace;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.entity.Display;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Interaction;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.Player;
import org.bukkit.event.Event;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.inventory.ClickType;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.event.inventory.PrepareItemCraftEvent;
import org.bukkit.event.player.PlayerInteractAtEntityEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.world.EntitiesLoadEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.persistence.PersistentDataContainer;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.Plugin;
import org.bukkit.util.Transformation;
import org.joml.Quaternionf;
import org.joml.Vector3f;

/**
 * Weihnachtsbaum zum Selberschmücken (Pascal 05.12.). Das Item (item_model weihnachten:weihnachtsbaum, vom Weihnachtsmann) stellt eine
 * Klickfläche (Interaction) samt Anzeige auf; der Schmuck liegt in deren Datencontainer und ist damit so dauerhaft wie die Welt. Alle
 * Anzeigen stehen an derselben Stelle und werden nur verschoben dargestellt: so liegt alles im selben Chunk. baeume.yml merkt sich nur,
 * wem wo ein Baum gehört (Grenze je Spieler, Abstand). Regeln ohne Server-Bezug: BaumRegeln.
 */
final class Weihnachtsbaum implements Listener {

    private static final String NS = "weihnachten";
    private static final String BAUM = "weihnachtsbaum";
    /** bei jeder Änderung am Aussehen hochzählen: schon aufgestellte Bäume werden dann beim Laden neu angezeigt */
    private static final int OPTIK = 2;

    private static final class Fenster implements InventoryHolder {
        private final UUID baum;
        private Inventory inventar;

        Fenster(UUID baum) {
            this.baum = baum;
        }

        @Override
        public Inventory getInventory() {
            return inventar;
        }
    }

    private record Eintrag(UUID besitzer, String welt, int x, int y, int z) {
    }

    private final Plugin plugin;
    private final NamespacedKey besitzerKey;
    private final NamespacedKey nameKey;
    private final NamespacedKey teilKey;
    private final NamespacedKey optikKey;
    private final Map<UUID, Eintrag> baeume = new HashMap<>();
    private final Map<UUID, Fenster> offen = new HashMap<>();
    private final Map<UUID, Long> zuletzt = new HashMap<>();
    private boolean aktiv;
    private int maxJeSpieler = 3;

    Weihnachtsbaum(Plugin plugin) {
        this.plugin = plugin;
        this.besitzerKey = new NamespacedKey(plugin, "baum_besitzer");
        this.nameKey = new NamespacedKey(plugin, "baum_name");
        this.teilKey = new NamespacedKey(plugin, "baum_teil");
        this.optikKey = new NamespacedKey(plugin, "baum_optik");
    }

    void laden(ConfigurationSection c) {
        aktiv = c != null && c.getBoolean("aktiv", false);
        maxJeSpieler = c == null ? 3 : c.getInt("max-je-spieler", 3);
        baeume.clear();
        YamlConfiguration y = YamlConfiguration.loadConfiguration(datei());
        for (String id : y.getKeys(false)) {
            try {
                baeume.put(UUID.fromString(id), new Eintrag(UUID.fromString(y.getString(id + ".besitzer", "")),
                        y.getString(id + ".welt"), y.getInt(id + ".x"), y.getInt(id + ".y"), y.getInt(id + ".z")));
            } catch (IllegalArgumentException e) {
                plugin.getLogger().warning("Baum: Eintrag " + id + " unlesbar");
            }
        }
        if (aktiv) {
            plugin.getLogger().info("Weihnachtsbaum: an, " + baeume.size() + " Bäume, je Spieler " + maxJeSpieler);
        }
        for (World w : Bukkit.getWorlds()) {
            w.getEntitiesByClass(Interaction.class).forEach(this::erneuern);
        }
    }

    private File datei() {
        return new File(plugin.getDataFolder(), "baeume.yml");
    }

    private void speichern() {
        YamlConfiguration y = new YamlConfiguration();
        baeume.forEach((id, e) -> {
            y.set(id + ".besitzer", e.besitzer().toString());
            y.set(id + ".welt", e.welt());
            y.set(id + ".x", e.x());
            y.set(id + ".y", e.y());
            y.set(id + ".z", e.z());
        });
        try {
            y.save(datei());
        } catch (IOException e) {
            plugin.getLogger().warning("Baum: baeume.yml nicht gespeichert: " + e.getMessage());
        }
    }

    // ---------- Items ----------

    private static String modell(ItemStack it) {
        if (it == null || it.getType().isAir() || !it.hasItemMeta()) {
            return null;
        }
        NamespacedKey k = it.getItemMeta().getItemModel();
        return k != null && k.getNamespace().equals(NS) ? k.getKey() : null;
    }

    private static boolean istBaumItem(ItemStack it) {
        return it != null && it.getType() == Material.PAPER && BAUM.equals(modell(it));
    }

    private static Component zeile(String text, NamedTextColor farbe) {
        return Component.text(text, farbe).decoration(TextDecoration.ITALIC, false);
    }

    private static ItemStack item(Material m, String modell, Component name, List<Component> lore) {
        ItemStack it = new ItemStack(m);
        ItemMeta meta = it.getItemMeta();
        if (modell != null) {
            meta.setItemModel(new NamespacedKey(NS, modell));
        }
        meta.itemName(name);
        if (lore != null) {
            meta.lore(lore);
        }
        it.setItemMeta(meta);
        return it;
    }

    /** dieselben Texte wie im Händlerangebot (spawn/weihnachtsmann.json) */
    static ItemStack baumItem() {
        return item(Material.PAPER, BAUM, Component.text("Weihnachtsbaum zum Selberschmücken"), List.of(
                zeile("Rechtsklick auf den Boden. Braucht 3×3 Platz.", NamedTextColor.GRAY),
                zeile("Nadelt nicht. Versprochen.", NamedTextColor.GRAY),
                zeile("Vom Weihnachtsmann · Winter 2026", NamedTextColor.AQUA)));
    }

    private static String anzeigeName(String modell) {
        String n = switch (modell) {
            case "stern" -> "Weihnachtsstern";
            case "lichterkette" -> "Lichterkette";
            case "zuckerstange" -> "Zuckerstange";
            case "lebkuchen" -> "Lebkuchen";
            case "schneemann" -> "Mini-Schneemann";
            case "rentier" -> "Mini-Rentier";
            case "laterne_stern" -> "Laterne mit Stern";
            case "kerze_glas" -> "Kerze im Glas";
            case "schneekugel" -> "Schneekugel";
            case "plaetzchen_teller" -> "Plätzchen-Teller";
            default -> modell.startsWith("kugel_") ? "Christbaumkugel" : "Geschenk";
        };
        return n;
    }

    // ---------- Aufstellen ----------

    @EventHandler(priority = EventPriority.HIGH)
    public void beimAufstellen(PlayerInteractEvent e) {
        if (!aktiv || e.getAction() != Action.RIGHT_CLICK_BLOCK || e.getHand() == null || !istBaumItem(e.getItem())) {
            return;
        }
        Block geklickt = e.getClickedBlock();
        Player p = e.getPlayer();
        if (geklickt == null || e.useItemInHand() == Event.Result.DENY || (geklickt.getType().isInteractable() && !p.isSneaking())) {
            return;
        }
        e.setCancelled(true);
        Block ziel = frei(geklickt) ? geklickt : e.getBlockFace() == BlockFace.UP ? geklickt.getRelative(BlockFace.UP) : null;
        if (ziel == null) {
            p.sendActionBar(zeile("Auf den Boden damit, nicht an die Wand.", NamedTextColor.GOLD));
            return;
        }
        if (!p.hasPermission("serverwahl.admin") && Bukkit.getPluginManager().getPlugin("WorldGuard") != null && !BaumSchutz.darfBauen(p, ziel)) {
            p.sendMessage(zeile("❄ Das ist Schutzgebiet. Dein Baum muss woanders nadeln.", NamedTextColor.GOLD));
            return;
        }
        if (!platzFrei(ziel)) {
            p.sendMessage(zeile("❄ Hier passt der Baum nicht. Er braucht 3×3 Blöcke und 3 Höhe, frei und mit festem Boden. Weihnachtsbäume sind Diven.", NamedTextColor.GOLD));
            umriss(p, ziel);
            return;
        }
        aufraeumen(p.getUniqueId(), ziel);
        for (Eintrag b : baeume.values()) {
            if (b.welt().equals(ziel.getWorld().getName()) && BaumRegeln.ueberlappt(b.x() - ziel.getX(), b.y() - ziel.getY(), b.z() - ziel.getZ())) {
                p.sendMessage(zeile("❄ Zu dicht am nächsten Baum. Die beiden vertragen sich nicht.", NamedTextColor.GOLD));
                umriss(p, ziel);
                return;
            }
        }
        if (baeume.values().stream().filter(b -> b.besitzer().equals(p.getUniqueId())).count() >= maxJeSpieler) {
            p.sendMessage(zeile("❄ Du hast schon " + maxJeSpieler + " Bäume. Das ist keine Wohnung mehr, das ist ein Wald.", NamedTextColor.GOLD));
            return;
        }
        Location ort = ziel.getLocation().add(0.5, 0, 0.5);
        Interaction baum = ort.getWorld().spawn(ort, Interaction.class, i -> {
            i.setPersistent(true);
            i.getPersistentDataContainer().set(besitzerKey, PersistentDataType.STRING, p.getUniqueId().toString());
            i.getPersistentDataContainer().set(nameKey, PersistentDataType.STRING, p.getName());
        });
        baeume.put(baum.getUniqueId(), new Eintrag(p.getUniqueId(), ziel.getWorld().getName(), ziel.getX(), ziel.getY(), ziel.getZ()));
        speichern();
        anzeigen(baum);
        if (p.getGameMode() != GameMode.CREATIVE) {
            ItemStack hand = p.getInventory().getItem(e.getHand());
            hand.setAmount(hand.getAmount() - 1);
        }
        p.getWorld().playSound(ort, Sound.BLOCK_GRASS_PLACE, 1f, 0.8f);
        p.sendMessage(zeile("🎄 Steht! Anklicken zum Schmücken, schleichen und draufhauen zum Einpacken.", NamedTextColor.GREEN));
        plugin.getLogger().info("Baum: " + p.getName() + " hat einen Baum aufgestellt");
    }

    private static boolean frei(Block b) {
        return b.getType().isAir() || b.getType() == Material.SNOW || (b.isReplaceable() && !b.isLiquid());
    }

    private static boolean platzFrei(Block mitte) {
        for (int dx = -1; dx <= 1; dx++) {
            for (int dz = -1; dz <= 1; dz++) {
                if (!mitte.getRelative(dx, -1, dz).isSolid()) {
                    return false;
                }
                for (int dy = 0; dy < 3; dy++) {
                    if (!frei(mitte.getRelative(dx, dy, dz))) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    /** roter Umriss der 3×3×3, nur für die Person, ein paar Sekunden */
    private void umriss(Player p, Block mitte) {
        Particle.DustOptions rot = new Particle.DustOptions(Color.RED, 1f);
        Location null0 = mitte.getLocation().add(-1, 0.05, -1);
        for (int mal = 0; mal < 6; mal++) {
            Bukkit.getScheduler().runTaskLater(plugin, () -> {
                if (!p.isOnline() || p.getWorld() != null0.getWorld()) {
                    return;
                }
                for (double t = 0; t <= 3; t += 0.25) {
                    for (double h : new double[] { 0, 3 }) {
                        p.spawnParticle(Particle.DUST, null0.clone().add(t, h, 0), 1, rot);
                        p.spawnParticle(Particle.DUST, null0.clone().add(t, h, 3), 1, rot);
                        p.spawnParticle(Particle.DUST, null0.clone().add(0, h, t), 1, rot);
                        p.spawnParticle(Particle.DUST, null0.clone().add(3, h, t), 1, rot);
                    }
                    for (int[] ecke : new int[][] { { 0, 0 }, { 0, 3 }, { 3, 0 }, { 3, 3 } }) {
                        p.spawnParticle(Particle.DUST, null0.clone().add(ecke[0], t, ecke[1]), 1, rot);
                    }
                }
            }, mal * 10L);
        }
    }

    /** Einträge ohne Baum (z. B. per /kill entfernt) vergessen, soweit der Chunk geladen ist */
    private void aufraeumen(UUID spieler, Block nahe) {
        boolean geaendert = baeume.entrySet().removeIf(en -> {
            Eintrag b = en.getValue();
            World w = Bukkit.getWorld(b.welt());
            boolean betrifft = b.besitzer().equals(spieler) || (w == nahe.getWorld()
                    && BaumRegeln.ueberlappt(b.x() - nahe.getX(), b.y() - nahe.getY(), b.z() - nahe.getZ()));
            return betrifft && w != null && w.isChunkLoaded(b.x() >> 4, b.z() >> 4)
                    && w.getChunkAt(b.x() >> 4, b.z() >> 4).isEntitiesLoaded() && Bukkit.getEntity(en.getKey()) == null;
        });
        if (geaendert) {
            speichern();
        }
    }

    // ---------- Anzeige ----------

    private ItemStack[] inhalt(Entity baum) {
        PersistentDataContainer d = baum.getPersistentDataContainer();
        ItemStack[] l = new ItemStack[BaumRegeln.SLOTS];
        for (int i = 0; i < l.length; i++) {
            byte[] roh = d.get(new NamespacedKey(plugin, "baum_s" + i), PersistentDataType.BYTE_ARRAY);
            if (roh != null) {
                l[i] = ItemStack.deserializeBytes(roh);
            }
        }
        return l;
    }

    private void setze(Entity baum, int slot, ItemStack it) {
        NamespacedKey k = new NamespacedKey(plugin, "baum_s" + slot);
        if (it == null) {
            baum.getPersistentDataContainer().remove(k);
        } else {
            baum.getPersistentDataContainer().set(k, PersistentDataType.BYTE_ARRAY, it.serializeAsBytes());
        }
    }

    private void anzeigeWeg(Entity baum) {
        String id = baum.getUniqueId().toString();
        for (Entity e : baum.getWorld().getNearbyEntities(baum.getLocation(), 1.5, 1.5, 1.5)) {
            if (e instanceof ItemDisplay && id.equals(e.getPersistentDataContainer().get(teilKey, PersistentDataType.STRING))) {
                e.remove();
            }
        }
    }

    @EventHandler
    public void beimLaden(EntitiesLoadEvent e) {
        e.getEntities().forEach(this::erneuern);
    }

    /** Baum mit altem Aussehen neu anzeigen, einen Tick später, damit seine alten Anzeigen sicher mit geladen sind */
    private void erneuern(Entity e) {
        if (istBaum(e) && e.getPersistentDataContainer().getOrDefault(optikKey, PersistentDataType.INTEGER, 1) < OPTIK) {
            Bukkit.getScheduler().runTask(plugin, () -> {
                if (e.isValid() && e.getPersistentDataContainer().getOrDefault(optikKey, PersistentDataType.INTEGER, 1) < OPTIK) {
                    anzeigen(e);
                    plugin.getLogger().info("Baum: Aussehen erneuert bei " + e.getLocation().toVector());
                }
            });
        }
    }

    private void anzeigen(Entity baum) {
        anzeigeWeg(baum);
        if (baum instanceof Interaction i) {
            i.setInteractionWidth(1.9f);
            i.setInteractionHeight(2.7f);
        }
        baum.getPersistentDataContainer().set(optikKey, PersistentDataType.INTEGER, OPTIK);
        // Baummodell (tools/baum.mjs): -8…32 Einheiten hoch, Mitte (8) liegt bei Größe 1 einen Block über dem Boden
        teil(baum, item(Material.PAPER, BAUM, Component.text("Baum"), null), 0, 1, 0, 1, 0, false);
        ItemStack[] l = inhalt(baum);
        for (int i = 0; i < l.length; i++) {
            String m = modell(l[i]);
            if (m == null) {
                continue;
            }
            BaumRegeln.Ort o = BaumRegeln.ort(i, m);
            ItemStack bild = l[i].clone();
            if (m.equals("lichterkette")) { // das Item ist ein flaches Bild, am Baum läuft ein Ring aus Birnchen
                ItemMeta meta = bild.getItemMeta();
                meta.setItemModel(new NamespacedKey(NS, "lichterkette_baum"));
                bild.setItemMeta(meta);
            }
            teil(baum, bild, o.x(), o.y(), o.z(), o.groesse(), o.drehung(), m.equals("lichterkette") || m.equals("stern"));
        }
    }

    private void teil(Entity baum, ItemStack it, double x, double y, double z, double groesse, double drehung, boolean leuchtet) {
        baum.getWorld().spawn(baum.getLocation().toBlockLocation().add(0.5, 0, 0.5), ItemDisplay.class, d -> {
            d.setItemStack(it);
            d.setPersistent(true);
            if (leuchtet) { // Lichter und Stern auch nachts hell
                d.setBrightness(new Display.Brightness(15, 15));
            }
            float g = (float) groesse;
            d.setTransformation(new Transformation(new Vector3f((float) x, (float) y, (float) z),
                    new Quaternionf().rotationY((float) Math.toRadians(drehung)), new Vector3f(g, g, g), new Quaternionf()));
            d.getPersistentDataContainer().set(teilKey, PersistentDataType.STRING, baum.getUniqueId().toString());
        });
    }

    // ---------- Klicks am Baum ----------

    private boolean istBaum(Entity e) {
        return e instanceof Interaction && e.getPersistentDataContainer().has(besitzerKey, PersistentDataType.STRING);
    }

    private boolean doppelt(Player p) {
        long jetzt = System.currentTimeMillis();
        Long vorher = zuletzt.put(p.getUniqueId(), jetzt);
        return vorher != null && jetzt - vorher < 300;
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void beimKlickAt(PlayerInteractAtEntityEvent e) {
        klick(e.getRightClicked(), e.getPlayer(), e.getHand(), e);
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void beimKlick(PlayerInteractEntityEvent e) {
        klick(e.getRightClicked(), e.getPlayer(), e.getHand(), e);
    }

    private void klick(Entity baum, Player p, EquipmentSlot hand, org.bukkit.event.Cancellable e) {
        if (!istBaum(baum)) {
            return;
        }
        e.setCancelled(true);
        if (!aktiv || hand != EquipmentSlot.HAND || doppelt(p)) {
            return;
        }
        darf(p, baum, () -> oeffnen(p, baum));
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void beimSchlag(EntityDamageByEntityEvent e) {
        if (!istBaum(e.getEntity())) {
            return;
        }
        e.setCancelled(true);
        if (!(e.getDamager() instanceof Player p) || !aktiv || doppelt(p)) {
            return;
        }
        if (!p.isSneaking()) {
            p.sendActionBar(zeile("Zum Einpacken schleichen und noch mal draufhauen.", NamedTextColor.GOLD));
            return;
        }
        darf(p, e.getEntity(), () -> einpacken(p, e.getEntity()));
    }

    /** Besitzer, gleicher Clan oder Admin. Der Clan des Besitzers wird nachgeladen, er kann offline sein. */
    private void darf(Player p, Entity baum, Runnable ja) {
        PersistentDataContainer d = baum.getPersistentDataContainer();
        UUID besitzer = UUID.fromString(d.get(besitzerKey, PersistentDataType.STRING));
        String name = d.getOrDefault(nameKey, PersistentDataType.STRING, "jemand");
        Runnable nein = () -> p.sendActionBar(zeile("Finger weg, das ist der Baum von " + name + ". Schmück deinen eigenen.", NamedTextColor.RED));
        if (p.getUniqueId().equals(besitzer) || p.hasPermission("serverwahl.admin")) {
            ja.run();
            return;
        }
        if (Bukkit.getPluginManager().getPlugin("LuckPerms") == null) {
            nein.run();
            return;
        }
        BaumClans.gleich(p.getUniqueId(), besitzer, gleich -> {
            Runnable dann = () -> {
                if (p.isOnline() && baum.isValid()) {
                    (gleich ? ja : nein).run();
                }
            };
            if (Bukkit.isPrimaryThread()) {
                dann.run();
            } else {
                Bukkit.getScheduler().runTask(plugin, dann);
            }
        });
    }

    private void oeffnen(Player p, Entity baum) {
        Fenster f = offen.get(baum.getUniqueId());
        if (f == null || f.inventar.getViewers().isEmpty()) {
            f = new Fenster(baum.getUniqueId());
            String name = baum.getPersistentDataContainer().getOrDefault(nameKey, PersistentDataType.STRING, "?");
            f.inventar = Bukkit.createInventory(f, 27, Component.text("Baum von " + name));
            offen.put(baum.getUniqueId(), f);
        }
        fuellen(f, baum);
        p.openInventory(f.inventar);
    }

    private void fuellen(Fenster f, Entity baum) {
        for (int g = 0; g < 4; g++) {
            f.inventar.setItem(g, schild(Material.YELLOW_STAINED_GLASS_PANE, "Daneben: die Spitze", "Nur Stern oder Laterne mit Stern"));
            f.inventar.setItem(g + 5, schild(Material.LIME_STAINED_GLASS_PANE, "So geht's", "Deko unten in deinem Inventar anklicken"));
        }
        f.inventar.setItem(13, schild(Material.GREEN_STAINED_GLASS_PANE, "Diese Reihe: Zweige", "Kugeln, Lichterkette, Zuckerstange, Lebkuchen"));
        f.inventar.setItem(22, schild(Material.RED_STAINED_GLASS_PANE, "Diese Reihe: unter den Baum", "Geschenke, Figuren, Kerzen, Naschzeug"));
        ItemStack[] l = inhalt(baum);
        for (int i = 0; i < l.length; i++) {
            f.inventar.setItem(BaumRegeln.guiSlot(i), l[i]);
        }
    }

    private static ItemStack schild(Material m, String name, String zusatz) {
        return item(m, null, Component.text(name, NamedTextColor.GOLD), List.of(zeile(zusatz, NamedTextColor.GRAY)));
    }

    private static void gib(Player p, ItemStack it) {
        p.getInventory().addItem(it).values().forEach(rest -> p.getWorld().dropItemNaturally(p.getLocation(), rest));
    }

    /** Alles wird abgebrochen und von Hand verschoben: die Wahrheit steht im Baum, so kann nichts doppelt entstehen. */
    @EventHandler
    public void beimInventarKlick(InventoryClickEvent e) {
        if (!(e.getView().getTopInventory().getHolder(false) instanceof Fenster f)) {
            return;
        }
        e.setCancelled(true);
        ClickType art = e.getClick();
        if (!(e.getWhoClicked() instanceof Player p) || e.getClickedInventory() == null
                || (art != ClickType.LEFT && art != ClickType.RIGHT && art != ClickType.SHIFT_LEFT && art != ClickType.SHIFT_RIGHT)) {
            return;
        }
        Entity baum = Bukkit.getEntity(f.baum);
        if (baum == null || !baum.isValid()) {
            Bukkit.getScheduler().runTask(plugin, () -> p.closeInventory());
            return;
        }
        ItemStack[] l = inhalt(baum);
        if (e.getClickedInventory() == f.inventar) {
            int slot = BaumRegeln.slotVonGui(e.getSlot());
            if (slot < 0 || l[slot] == null) {
                return;
            }
            setze(baum, slot, null);
            gib(p, l[slot]);
            plugin.getLogger().info("Baum: " + p.getName() + " nimmt " + modell(l[slot]));
        } else {
            ItemStack quelle = e.getCurrentItem();
            if (quelle == null || quelle.getType().isAir()) {
                return;
            }
            Set<Integer> belegt = new HashSet<>();
            for (int i = 0; i < l.length; i++) {
                if (l[i] != null) {
                    belegt.add(i);
                }
            }
            String m = modell(quelle);
            int slot = BaumRegeln.freierSlot(belegt, m);
            if (slot < 0) {
                boolean deko = BaumRegeln.freierSlot(Set.of(), m) >= 0;
                p.sendActionBar(zeile(deko ? "Dafür ist kein Platz mehr am Baum." : "Das hängt man nicht an einen Baum. Nur Weihnachtsdeko.", NamedTextColor.GOLD));
                return;
            }
            ItemStack eins = quelle.clone();
            eins.setAmount(1);
            setze(baum, slot, eins);
            quelle.setAmount(quelle.getAmount() - 1);
            p.playSound(p.getLocation(), Sound.BLOCK_AMETHYST_BLOCK_CHIME, 0.6f, 1.4f);
            plugin.getLogger().info("Baum: " + p.getName() + " hängt " + m + " hin");
        }
        fuellen(f, baum);
        anzeigen(baum);
    }

    @EventHandler
    public void beimZiehen(InventoryDragEvent e) {
        if (e.getView().getTopInventory().getHolder(false) instanceof Fenster) {
            e.setCancelled(true);
        }
    }

    private void einpacken(Player p, Entity baum) {
        if (!baum.isValid()) {
            return;
        }
        Fenster f = offen.remove(baum.getUniqueId());
        if (f != null) {
            new ArrayList<>(f.inventar.getViewers()).forEach(v -> v.closeInventory());
        }
        Location ort = baum.getLocation().add(0, 0.5, 0);
        for (ItemStack it : inhalt(baum)) {
            if (it != null) {
                ort.getWorld().dropItemNaturally(ort, it);
            }
        }
        ort.getWorld().dropItemNaturally(ort, baumItem());
        anzeigeWeg(baum);
        baum.remove();
        baeume.remove(baum.getUniqueId());
        speichern();
        p.sendActionBar(zeile("Baum eingepackt, alles liegt davor.", NamedTextColor.GREEN));
        plugin.getLogger().info("Baum: " + p.getName() + " hat einen Baum eingepackt");
    }

    /** nicht versehentlich als Papier verbasteln */
    @EventHandler
    public void beimCraften(PrepareItemCraftEvent e) {
        for (ItemStack it : e.getInventory().getMatrix()) {
            if (istBaumItem(it)) {
                e.getInventory().setResult(null);
                return;
            }
        }
    }

    // ---------- Befehl ----------

    String befehl(String[] args) {
        if (args.length >= 3 && args[1].equals("geben")) {
            Player p = Bukkit.getPlayerExact(args[2]);
            if (p == null) {
                return "Spieler " + args[2] + " ist nicht online";
            }
            gib(p, baumItem());
            for (String m : BaumRegeln.TESTSATZ) {
                gib(p, item(Material.PAPER, m, Component.text(anzeigeName(m)), null));
            }
            return "Baum und " + BaumRegeln.TESTSATZ.size() + " Teile Deko an " + p.getName();
        }
        return "Weihnachtsbaum " + (aktiv ? "an" : "aus") + ", " + baeume.size() + " aufgestellt. /serverwahl baum geben <spieler>";
    }
}
