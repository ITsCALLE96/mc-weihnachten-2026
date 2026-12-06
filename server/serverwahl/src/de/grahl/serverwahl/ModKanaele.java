package de.grahl.serverwahl;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.function.ObjLongConsumer;
import java.util.logging.Logger;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;

/**
 * Still und nur zur Information: welche Mods nutzen die Spieler, die nicht zu unserem Pack gehören?
 * Der Client meldet beim Beitritt seine Plugin-Kanäle an (Fabric: alles, was Mods empfangen können) und seinen Brand.
 * Daraus entsteht eine Zeile je Beitritt in mod-kanaele.log und eine Kurzübersicht je Spieler in mod-uebersicht.txt.
 * Kein Kick, keine Meldung, nichts sichtbar. Nur Kanalnamen und Brand, keine IP. Die Dateien bleiben im Plugin-Ordner.
 */
final class ModKanaele implements Listener {

    /** Namensraum → Mod, die ihn benutzt. Bekannte Mods, die nicht zu unserem Pack gehören. */
    static final Map<String, String> BEKANNT = Map.ofEntries(
            Map.entry("servux", "Litematica / MiniHUD / Tweakeroo (Servux)"),
            Map.entry("litematica", "Litematica"),
            Map.entry("syncmatica", "Syncmatica (Litematica)"),
            Map.entry("tweakeroo", "Tweakeroo"),
            Map.entry("minihud", "MiniHUD"),
            Map.entry("itemscroller", "Item Scroller"),
            Map.entry("wdl", "World Downloader"),
            Map.entry("carpet", "Carpet"),
            Map.entry("journeymap", "JourneyMap"),
            Map.entry("voxelmap", "VoxelMap"),
            Map.entry("worldinfo", "VoxelMap / JourneyMap (Welt-ID)"),
            Map.entry("essential", "Essential"));

    /** Namensräume, die zu Minecraft, Fabric, Proxy oder den Mods unseres Packs gehören (Stand 06.12.2026, ohne Litematica und MaLiLib) */
    static final Set<String> PACK = Set.of(
            "minecraft", "fabric", "c", "bungeecord", "velocity", "paper", "floodgate", "geyser",
            "appleskin", "armor-hider", "armorposer", "axiom", "badoptimizations", "betteradvancements", "betterblockentities",
            "betterf3", "betterstats", "blockmarker", "boatiview", "bookshelfinspector", "bundlesbeyond", "chat_heads",
            "cinematiczoom", "clickthrough", "clientsort", "cloth-config", "continuity", "controlling", "debugify",
            "dynamic_fps", "easyshulkerboxes", "eg_entity_outlines", "enchdesc", "entity_model_features", "entity_texture_features",
            "entityculling", "eunomia", "euphoria_patcher", "extremesoundmuffler", "fabric-api", "fabric-language-kotlin",
            "fallingleaves", "fancymenu", "ferritecore", "forgeconfigapiport", "freecam", "fullscreenfix", "gammautils",
            "herenthere", "immediatelyfast", "iris", "iris_search", "jade", "jei", "ji-afk-cinematic", "konkrete",
            "lambdynlights", "languagereload", "light-overlay", "lithium", "locator-heads", "lss", "make_bubbles_pop",
            "melody", "mezz_config", "modmenu", "morechathistory", "moreculling", "moremousetweaks", "mousetweaks",
            "multi-key-bindings", "nochatreports", "notenoughanimations", "overlaylib", "packed_packs", "particlerain",
            "peek", "placeholder-api", "prickle", "puzzleslib", "questdetails", "quick-pack", "scribble", "searchables",
            "shulkerboxtooltip", "simplefog", "simplevoiceanimations", "skinlayers3d", "smoothtexturefix", "sodium",
            "sodium-extra", "status-effect-bars", "tcdcommons", "visuality", "voicechat", "voicechat-names", "voxy",
            "worldedit", "xaerominimap", "xaeroworldmap", "yet_another_config_lib_v3", "zoomify",
            "distanthorizons");

    private static final long NACH = 100L;
    /** So lange bleiben Einträge; wer 30 Tage nicht da war, fällt aus Log und Übersicht */
    static final int TAGE = 30;
    private static final DateTimeFormatter ZEIT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    static final String LOG = "mod-kanaele.log";
    static final String UEBERSICHT = "mod-uebersicht.txt";

    /** Ergebnis der Einordnung: bekannte fremde Mods (mit Kanal) und Kanäle unbekannter Herkunft */
    record Befund(List<String> erkannt, List<String> unbekannt) {
        boolean leer() {
            return erkannt.isEmpty() && unbekannt.isEmpty();
        }
    }

    private final Path ordner;
    private final ObjLongConsumer<Runnable> spaeter;
    private final Supplier<LocalDateTime> jetzt;
    private final Logger log;
    /** Kanäle, die beim letzten Eintrag je Spieler standen, damit ein Nachtrag beim Verlassen nur bei Änderung entsteht */
    private final Map<UUID, Set<String>> zuletzt = new LinkedHashMap<>();
    private boolean an = true;

    ModKanaele(Path ordner, ObjLongConsumer<Runnable> spaeter, Supplier<LocalDateTime> jetzt, Logger log) {
        this.ordner = ordner;
        this.spaeter = spaeter;
        this.jetzt = jetzt;
        this.log = log;
    }

    void laden(boolean an) {
        this.an = an;
        if (an && !aufgeraeumt) {
            aufgeraeumt = true;
            spaeter.accept(this::aufraeumen, NACH * 2);
        }
    }

    private boolean aufgeraeumt;

    /** Alte Einträge entfernen und die Übersicht neu schreiben (beim Start und bei jedem Eintrag) */
    void aufraeumen() {
        try {
            Path f = ordner.resolve(LOG);
            if (!Files.exists(f)) {
                return;
            }
            List<String> alt = Files.readAllLines(f, StandardCharsets.UTF_8);
            List<String> neu = kuerzen(alt, jetzt.get());
            if (neu.size() != alt.size()) {
                Files.write(f, neu, StandardCharsets.UTF_8);
            }
            Files.writeString(ordner.resolve(UEBERSICHT), uebersicht(neu), StandardCharsets.UTF_8);
        } catch (IOException ex) {
            log.warning("mod-kanaele: " + ex.getMessage());
        }
    }

    /** Zeilen, deren Zeit (die ersten 19 Zeichen) länger als TAGE zurückliegt, fallen weg; nicht lesbare Zeilen bleiben */
    static List<String> kuerzen(List<String> zeilen, LocalDateTime jetzt) {
        LocalDateTime grenze = jetzt.minusDays(TAGE);
        List<String> neu = new ArrayList<>();
        for (String z : zeilen) {
            try {
                if (LocalDateTime.parse(z.substring(0, 19), ZEIT).isBefore(grenze)) {
                    continue;
                }
            } catch (RuntimeException ex) {
                // bleibt stehen
            }
            neu.add(z);
        }
        return neu;
    }

    static String namensraum(String kanal) {
        int i = kanal.indexOf(':');
        return i < 0 ? "" : kanal.substring(0, i).toLowerCase(java.util.Locale.ROOT);
    }

    /** Ordnet die angemeldeten Kanäle ein: bekannte fremde Mods, sonst unbekannte Namensräume außerhalb des Packs */
    static Befund einordnen(Collection<String> kanaele) {
        Map<String, Set<String>> erkannt = new LinkedHashMap<>();
        Set<String> unbekannt = new TreeSet<>();
        for (String k : new TreeSet<>(kanaele)) {
            String ns = namensraum(k);
            if (ns.isEmpty() || PACK.contains(ns)) {
                continue;
            }
            String mod = BEKANNT.get(ns);
            if (mod != null) {
                erkannt.computeIfAbsent(mod, x -> new TreeSet<>()).add(k);
            } else {
                unbekannt.add(k);
            }
        }
        List<String> e = new ArrayList<>();
        erkannt.forEach((mod, ks) -> e.add(mod + " (" + String.join(", ", ks) + ")"));
        return new Befund(e, new ArrayList<>(unbekannt));
    }

    @EventHandler
    public void beimBeitritt(PlayerJoinEvent e) {
        if (!an) {
            return;
        }
        Player p = e.getPlayer();
        spaeter.accept(() -> eintragen(p, ""), NACH);
    }

    /** Beim Verlassen nur nachtragen, wenn inzwischen weitere Kanäle dazugekommen sind */
    @EventHandler
    public void beimVerlassen(PlayerQuitEvent e) {
        if (!an) {
            return;
        }
        Player p = e.getPlayer();
        Set<String> davor = zuletzt.remove(p.getUniqueId());
        if (davor != null && !davor.equals(new TreeSet<>(p.getListeningPluginChannels()))) {
            eintragen(p, " (Nachtrag beim Verlassen)");
        }
    }

    private void eintragen(Player p, String zusatz) {
        if (!an || !p.isOnline() && zusatz.isEmpty()) {
            return;
        }
        Set<String> kanaele = new TreeSet<>(p.getListeningPluginChannels());
        zuletzt.put(p.getUniqueId(), kanaele);
        Befund b = einordnen(kanaele);
        String brand = p.getClientBrandName();
        String zeile = String.join(" | ",
                jetzt.get().format(ZEIT),
                p.getName(),
                p.getUniqueId().toString(),
                "brand=" + (brand == null || brand.isBlank() ? "?" : brand.replace('|', '/').replace('\n', ' ')),
                "erkannt: " + (b.erkannt().isEmpty() ? "-" : String.join("; ", b.erkannt())),
                "unbekannt: " + (b.unbekannt().isEmpty() ? "-" : String.join(", ", b.unbekannt())),
                "alle(" + kanaele.size() + "): " + String.join(",", kanaele)) + zusatz;
        try {
            Files.createDirectories(ordner);
            Files.writeString(ordner.resolve(LOG), zeile + System.lineSeparator(), StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException ex) {
            log.warning("mod-kanaele: " + ex.getMessage());
            return;
        }
        aufraeumen();
    }

    /** Kurzübersicht je Spieler (jeweils der letzte Eintrag), erst die mit erkennbaren Mods außerhalb des Packs */
    static String uebersicht(List<String> zeilen) {
        Map<String, String[]> je = new LinkedHashMap<>();
        for (String z : zeilen) {
            String[] t = z.split(" \\| ", 7);
            if (t.length >= 6) {
                je.remove(t[2]);
                je.put(t[2], t);
            }
        }
        List<String> mit = new ArrayList<>();
        List<String> ohne = new ArrayList<>();
        for (String[] t : je.values()) {
            boolean e = !t[4].equals("erkannt: -");
            boolean u = !t[5].equals("unbekannt: -");
            String kopf = t[1] + " (zuletzt " + t[0] + ", " + t[3] + ")";
            if (e || u) {
                mit.add(kopf + (e ? "\n    " + t[4] : "") + (u ? "\n    " + t[5] : ""));
            } else {
                ohne.add(kopf);
            }
        }
        StringBuilder sb = new StringBuilder("Mods außerhalb des Packs (nur Information, aus den angemeldeten Kanälen)\n");
        sb.append("Spieler mit erkennbaren oder unbekannten Kanälen: ").append(mit.size()).append("\n\n");
        mit.forEach(s -> sb.append(s).append("\n"));
        sb.append("\nOhne Auffälligkeit: ").append(ohne.size()).append("\n");
        ohne.forEach(s -> sb.append("  ").append(s).append("\n"));
        return sb.toString();
    }
}
