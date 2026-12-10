package de.grahl.serverwahl;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.regex.Pattern;

import com.google.gson.JsonArray;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;

import net.luckperms.api.LuckPerms;
import net.luckperms.api.LuckPermsProvider;
import net.luckperms.api.model.group.Group;
import net.luckperms.api.model.user.User;
import net.luckperms.api.node.NodeType;
import net.luckperms.api.node.matcher.NodeMatcher;
import net.luckperms.api.node.types.InheritanceNode;
import net.luckperms.api.node.types.MetaNode;
import net.luckperms.api.node.types.PrefixNode;

import org.bukkit.Bukkit;
import org.bukkit.OfflinePlayer;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.plugin.Plugin;

/**
 * Clans in Selbstverwaltung über Discord (Pascal 01.11., Vertrag server/clans-api.md): Endpunkte /clans der Whitelist-API (nur Hub, gleicher
 * Zugang). Speicher ist LuckPerms: Gruppe clan-&lt;kürzel&gt; mit Präfix „&amp;&lt;farbe&gt;[KÜRZEL]“ (Priorität 100), Meta clan.name/farbe/leiter/gegruendet
 * und clan.einladung.&lt;uuid&gt; (Ablauf) an der Gruppe, Meta clan.seit am Mitglied. Die Anzeige (Tab, Chat, Kopf) macht Namen über den Präfix.
 * Discord-IDs ordnet die Whitelist-Datei Minecraft-Konten zu (je Person ein Java- und ein Bedrock-Konto, Pascal 07.12.): Clan-Mitgliedschaft,
 * Austritt und Einladungen gelten für die Person, also für alle ihre Konten; Listen zeigen jede Person einmal. Läuft im Thread der API (ein Thread, also nacheinander); LuckPerms-Aufrufe
 * blockieren dort mit join(), Bukkit-Daten (bekannte Spielernamen) holt callSyncMethod vom Haupt-Thread.
 */
final class Clans {

    static final Map<String, Character> FARBEN = new LinkedHashMap<>();

    static {
        FARBEN.put("dark_red", '4');
        FARBEN.put("red", 'c');
        FARBEN.put("gold", '6');
        FARBEN.put("yellow", 'e');
        FARBEN.put("dark_green", '2');
        FARBEN.put("green", 'a');
        FARBEN.put("aqua", 'b');
        FARBEN.put("dark_aqua", '3');
        FARBEN.put("dark_blue", '1');
        FARBEN.put("blue", '9');
        FARBEN.put("light_purple", 'd');
        FARBEN.put("dark_purple", '5');
        FARBEN.put("white", 'f');
        FARBEN.put("gray", '7');
    }

    private static final Pattern KUERZEL = Pattern.compile("[A-Z0-9]{2,10}");
    private static final Pattern NAME = Pattern.compile("[\\p{L}0-9 _'\\-]{3,32}");
    private static final String GRUPPE = "clan-";
    private static final String M_NAME = "clan.name";
    private static final String M_FARBE = "clan.farbe";
    private static final String M_LEITER = "clan.leiter";
    private static final String M_GEGRUENDET = "clan.gegruendet";
    private static final String M_EINLADUNG = "clan.einladung.";
    private static final String M_SEIT = "clan.seit";
    /** Mods (Team-System 2.0, 09.12.): clan.mod.&lt;uuid&gt; = Zeitpunkt der Ernennung, an der Gruppe */
    private static final String M_MOD = "clan.mod.";
    static final String LEITER = "leiter";
    static final String MOD = "mod";
    static final String MITGLIED = "mitglied";
    /** höchstens so viele offene Einladungen je Clan (Bot-Session 01.11.) */
    static final int MAX_EINLADUNGEN = 20;

    private static boolean istGueltig(String bis, Instant jetzt) {
        try {
            return Instant.parse(bis).isAfter(jetzt);
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** Antwort an die API */
    record Antwort(int status, JsonObject json) {
    }

    /** Zuordnung Discord ↔ Minecraft aus der Whitelist-Datei */
    interface Konten {
        /** Discord-ID → alle Konten [uuid, name], Java zuerst; leer wenn nicht eingetragen */
        List<String[]> alle(String discord);

        /** UUID → Discord-ID oder null */
        String discordVon(UUID uuid);
    }

    private final Plugin plugin;
    private final Konten konten;
    private LuckPerms lp;
    private boolean aktiv;
    private int einladungTage = 7;
    private List<String> sperrliste = List.of();
    private List<String> beleidigungen = List.of();
    /** Discord-IDs der Admins; leer = der Bot (Schlüssel + IP) ist vertrauenswürdig und prüft is_admin() selbst */
    private Set<String> admins = Set.of();

    Clans(Plugin plugin, Konten konten) {
        this.plugin = plugin;
        this.konten = konten;
    }

    void laden(ConfigurationSection c, List<String> nickSperrliste) {
        aktiv = c != null && c.getBoolean("aktiv", false);
        if (!aktiv) {
            return;
        }
        try {
            lp = LuckPermsProvider.get();
        } catch (IllegalStateException | NoClassDefFoundError e) {
            plugin.getLogger().warning("Clan/Team: LuckPerms nicht geladen, Clans/Teams aus");
            aktiv = false;
            return;
        }
        einladungTage = Math.max(1, c.getInt("einladung-tage", 7));
        admins = new HashSet<>(c.getStringList("admins"));
        List<String> s = new ArrayList<>(nickSperrliste);
        c.getStringList("sperrliste").forEach(w -> s.add(Namen.grundform(w)));
        sperrliste = s;
        List<String> b = new ArrayList<>();
        Path woerter = plugin.getDataFolder().toPath().resolve(c.getString("woerter-datei", "clans-woerter.txt"));
        try {
            if (Files.exists(woerter)) {
                for (String z : Files.readAllLines(woerter, StandardCharsets.UTF_8)) {
                    String f = Namen.grundform(z.strip());
                    if (!z.strip().startsWith("#") && f.length() >= 3) {
                        b.add(f);
                    }
                }
            }
        } catch (IOException e) {
            plugin.getLogger().warning("Clan/Team: " + woerter + " nicht lesbar: " + e.getMessage());
        }
        beleidigungen = b;
        plugin.getLogger().info("Clan/Team: an, Sperrliste " + sperrliste.size() + ", Wortliste " + beleidigungen.size() + " (" + woerter.getFileName() + ")");
    }

    boolean aktiv() {
        return aktiv;
    }

    // ---------- Prüfungen (statisch, für den Test) ----------

    /** Format von Kürzel, Name, Farbe; null = in Ordnung, sonst Fehlercode */
    static String formatFehler(String kuerzel, String name, String farbe) {
        if (kuerzel == null || !KUERZEL.matcher(kuerzel).matches()) {
            return "kuerzel";
        }
        if (name == null || !NAME.matcher(name).matches() || !name.equals(name.strip()) || name.contains("  ")) {
            return "name";
        }
        if (farbe == null || !FARBEN.containsKey(farbe)) {
            return "farbe";
        }
        return null;
    }

    /** Amts-Nachahmung im Namen (Leitung 01.11.): nur als ganzes Wort; TEAM, CREW usw. sind im Namen erlaubt */
    static final List<String> AEMTER = List.of("admin", "mod", "moderator", "owner", "staff", "support", "server", "konsole", "console");

    /** Name normieren (Bot-Session 01.11.): außen trimmen, Mehrfach-Leerzeichen zu einem */
    static String nameNormieren(String name) {
        return name == null ? null : name.strip().replaceAll("\\s+", " ");
    }

    /** Name gesperrt? null = nein, sonst „beleidigung“ (Wortliste, als Teil) oder „sperrliste“ (Amt als ganzes Wort) */
    static String nameGrund(String name, List<String> beleid) {
        String form = Namen.grundform(name);
        for (String b : beleid) {
            if (form.contains(b)) {
                return "beleidigung";
            }
        }
        for (String w : name.split("[\\s_'\\-]+")) {
            String f = Namen.grundform(w);
            if (AEMTER.stream().anyMatch(a -> Namen.grundform(a).equals(f))) {
                return "sperrliste";
            }
        }
        return null;
    }

    /** gesperrt? null = nein, sonst „sperrliste“ oder „beleidigung“. Kurze Sperrwörter (unter 5) nur als ganzes Wort, längere auch als Teil (wie /nick) */
    static String sperrGrund(String text, List<String> sperr, List<String> beleid) {
        String form = Namen.grundform(text);
        Set<String> woerter = new HashSet<>();
        for (String w : text.split("[\\s_'\\-]+")) {
            woerter.add(Namen.grundform(w));
        }
        for (String s : sperr) {
            if (!s.isEmpty() && (s.length() >= 5 ? form.contains(s) : form.equals(s) || woerter.contains(s))) {
                return "sperrliste";
            }
        }
        for (String b : beleid) {
            if (form.contains(b)) {
                return "beleidigung";
            }
        }
        return null;
    }

    static String gruppe(String kuerzel) {
        return GRUPPE + kuerzel.toLowerCase(Locale.ROOT);
    }

    static String praefix(String kuerzel, String farbe) {
        return "&" + FARBEN.get(farbe) + "[" + kuerzel + "]";
    }

    // ---------- Farben (jede nur einmal, 10.12.) ----------

    /** gehört den Admins; kein Clan/Team kann sie neu wählen */
    static final String ADMIN_FARBE = "red";

    /**
     * Wem gehört die Farbe? „admin“ für die Admin-Farbe, sonst das Kürzel des ersten anderen Teams damit; null = frei.
     * {@code teamFarben}: Kürzel → Farbe; {@code eigenes}: Kürzel, das nicht zählt (oder null).
     */
    static String farbBesitzer(String farbe, Map<String, String> teamFarben, String eigenes) {
        if (ADMIN_FARBE.equals(farbe)) {
            return "admin";
        }
        return teamFarben.entrySet().stream().filter(e -> !e.getKey().equals(eigenes) && farbe.equals(e.getValue()))
                .map(Map.Entry::getKey).findFirst().orElse(null);
    }

    // ---------- Rollen (Team-System 2.0, statisch, für den Test) ----------

    /** Leiter und Mods dürfen einladen, Einladungen zurückziehen und Name/Farbe ändern */
    static boolean darfVerwalten(String rolle) {
        return LEITER.equals(rolle) || MOD.equals(rolle);
    }

    /** Wer darf wen rauswerfen (Austritt ist etwas anderes): Leiter alle anderen, Mod nur normale Mitglieder, Mitglied niemanden */
    static boolean darfRauswerfen(String akteur, String ziel) {
        if (LEITER.equals(akteur)) {
            return !LEITER.equals(ziel);
        }
        return MOD.equals(akteur) && MITGLIED.equals(ziel);
    }

    /** Nachfolger des Leiters: dienstältester Mod, sonst dienstältestes Mitglied. Liste ohne den Abgehenden, nach Dienstalter sortiert; null bei leerer Liste */
    static UUID nachfolger(List<UUID> nachDienstalter, Set<UUID> mods) {
        for (UUID u : nachDienstalter) {
            if (mods.contains(u)) {
                return u;
            }
        }
        return nachDienstalter.isEmpty() ? null : nachDienstalter.get(0);
    }

    // ---------- Lesen ----------

    private record Mitglied(UUID uuid, String name, Instant seit) {
    }

    /** je Person ein Konto (das erste ihrer Konten, das dabei ist), Reihenfolge nach dem ersten Auftreten; ohne Discord zählt jedes Konto */
    static List<UUID> personen(List<UUID> konten, Function<UUID, String> discordVon, Function<String, List<UUID>> alle) {
        Set<UUID> da = new HashSet<>(konten);
        LinkedHashSet<UUID> ergebnis = new LinkedHashSet<>();
        for (UUID u : konten) {
            String d = discordVon.apply(u);
            ergebnis.add(d == null ? u : alle.apply(d).stream().filter(da::contains).findFirst().orElse(u));
        }
        return new ArrayList<>(ergebnis);
    }

    private List<UUID> uuids(String discord) {
        return konten.alle(discord).stream().map(k -> UUID.fromString(k[0])).toList();
    }

    private List<Mitglied> jePerson(List<Mitglied> m) {
        List<UUID> wer = personen(m.stream().map(Mitglied::uuid).toList(), konten::discordVon, this::uuids);
        return wer.stream().map(u -> m.stream().filter(x -> x.uuid().equals(u)).findFirst().orElseThrow()).toList();
    }

    /** Clan der Person: der erste, in dem eines ihrer Konten ist */
    private Group clanVonPerson(List<UUID> us) {
        for (UUID u : us) {
            Group g = clanVon(u);
            if (g != null) {
                return g;
            }
        }
        return null;
    }

    /** ist eines der Konten die Leitung? */
    private static boolean leitet(Group g, List<UUID> us) {
        String l = meta(g, M_LEITER);
        return l != null && us.stream().anyMatch(u -> u.toString().equals(l));
    }

    private static boolean eingeladen(Group g, List<UUID> us, Instant jetzt) {
        return us.stream().anyMatch(u -> {
            String bis = meta(g, M_EINLADUNG + u);
            return bis != null && istGueltig(bis, jetzt);
        });
    }

    /** Einladungen aller Konten entfernen; true, wenn eine da war */
    private boolean einladungenWeg(Group g, List<UUID> us) {
        boolean da = false;
        for (UUID u : us) {
            if (meta(g, M_EINLADUNG + u) != null) {
                metaSetzen(g, M_EINLADUNG + u, null);
                da = true;
            }
        }
        if (da) {
            gruppeAendern(g);
        }
        return da;
    }

    /** Konten derselben Person ohne Clan in den Clan der Person nehmen (z. B. Bedrock nachträglich angemeldet) */
    synchronized void angleichen(String discord) {
        if (!aktiv) {
            return;
        }
        List<UUID> us = uuids(discord);
        if (us.size() < 2) {
            return;
        }
        Group g = clanVonPerson(us);
        if (g == null) {
            return;
        }
        for (UUID u : us) {
            if (clanVon(u) == null) {
                eintreten(u, g);
                plugin.getLogger().info("Clan/Team: zweites Konto in " + kuerzelVon(g) + " aufgenommen");
            }
        }
    }

    private static String meta(Group g, String key) {
        return g.getNodes(NodeType.META).stream().filter(n -> n.getMetaKey().equals(key)).map(MetaNode::getMetaValue).findFirst().orElse(null);
    }

    private static Set<UUID> mods(Group g) {
        Set<UUID> s = new HashSet<>();
        for (MetaNode n : g.getNodes(NodeType.META)) {
            if (n.getMetaKey().startsWith(M_MOD)) {
                try {
                    s.add(UUID.fromString(n.getMetaKey().substring(M_MOD.length())));
                } catch (IllegalArgumentException ignoriert) {
                    // kaputter Eintrag
                }
            }
        }
        return s;
    }

    /** Rolle einer Person im Clan (gilt für alle ihre Konten): leiter, mod oder mitglied */
    private static String rolleVon(Group g, List<UUID> us) {
        if (leitet(g, us)) {
            return LEITER;
        }
        return us.stream().anyMatch(u -> meta(g, M_MOD + u) != null) ? MOD : MITGLIED;
    }

    /** alle Konten der Person, zu der dieses Konto gehört (ohne Discord nur es selbst) */
    private List<UUID> personKonten(UUID u) {
        String d = konten.discordVon(u);
        List<UUID> us = d == null ? List.of() : uuids(d);
        return us.contains(u) ? us : List.of(u);
    }

    /** Mod-Eintrag bei allen Konten entfernen (speichert nicht) */
    private static void modWeg(Group g, List<UUID> us) {
        us.forEach(u -> metaSetzen(g, M_MOD + u, null));
    }

    private List<Group> clanGruppen() {
        lp.getGroupManager().loadAllGroups().join();
        return lp.getGroupManager().getLoadedGroups().stream().filter(g -> g.getName().startsWith(GRUPPE))
                .sorted(Comparator.comparing(Group::getName)).toList();
    }

    private Group gruppeHolen(String kuerzel) throws DiscordWhitelist.ApiFehler {
        String k = kuerzel.toUpperCase(Locale.ROOT);
        if (!k.matches("[A-Z0-9]{1,16}")) {
            throw new DiscordWhitelist.ApiFehler(404, "clan");
        }
        Group g = lp.getGroupManager().loadGroup(gruppe(k)).join().orElse(null);
        if (g == null) {
            throw new DiscordWhitelist.ApiFehler(404, "clan");
        }
        return g;
    }

    private static String kuerzelVon(Group g) {
        return g.getName().substring(GRUPPE.length()).toUpperCase(Locale.ROOT);
    }

    private List<Mitglied> mitglieder(Group g) {
        Map<UUID, Collection<InheritanceNode>> treffer = lp.getUserManager()
                .searchAll(NodeMatcher.key(InheritanceNode.builder(g.getName()).build())).join();
        List<Mitglied> l = new ArrayList<>();
        for (UUID u : treffer.keySet()) {
            User user = lp.getUserManager().loadUser(u).join();
            String seit = user.getCachedData().getMetaData().getMetaValue(M_SEIT);
            Instant s;
            try {
                s = seit == null ? Instant.EPOCH : Instant.parse(seit);
            } catch (RuntimeException e) {
                s = Instant.EPOCH;
            }
            l.add(new Mitglied(u, user.getUsername() == null ? u.toString() : user.getUsername(), s));
        }
        l.sort(Comparator.comparing(Mitglied::seit).thenComparing(Mitglied::name));
        return l;
    }

    /** Clan des Spielers (erste clan-Gruppe als direkter Parent) oder null */
    private Group clanVon(UUID u) {
        User user = lp.getUserManager().loadUser(u).join();
        for (InheritanceNode n : user.getNodes(NodeType.INHERITANCE)) {
            if (n.getGroupName().startsWith(GRUPPE)) {
                Group g = lp.getGroupManager().loadGroup(n.getGroupName()).join().orElse(null);
                if (g != null) {
                    return g;
                }
            }
        }
        return null;
    }

    private JsonObject person(UUID u, String name) {
        JsonObject o = new JsonObject();
        String d = konten.discordVon(u);
        if (d == null) {
            o.add("discord", JsonNull.INSTANCE);
        } else {
            o.addProperty("discord", d);
        }
        o.addProperty("name", name);
        o.addProperty("uuid", u.toString());
        return o;
    }

    private JsonObject clanJson(Group g) {
        List<Mitglied> alleKonten = mitglieder(g);
        List<Mitglied> m = jePerson(alleKonten);
        JsonObject o = new JsonObject();
        o.addProperty("kuerzel", kuerzelVon(g));
        o.addProperty("name", meta(g, M_NAME));
        o.addProperty("farbe", meta(g, M_FARBE));
        o.addProperty("gegruendet", meta(g, M_GEGRUENDET));
        String leiter = meta(g, M_LEITER);
        String leiterDiscord = alleKonten.stream().filter(x -> x.uuid().toString().equals(leiter)).findFirst()
                .map(x -> konten.discordVon(x.uuid())).orElse(null);
        Mitglied l = m.stream().filter(x -> x.uuid().toString().equals(leiter)
                || leiterDiscord != null && leiterDiscord.equals(konten.discordVon(x.uuid()))).findFirst().orElse(null);
        o.add("leiter", l == null ? JsonNull.INSTANCE : person(l.uuid(), l.name()));
        JsonArray a = new JsonArray();
        for (Mitglied x : m) {
            JsonObject p = person(x.uuid(), x.name());
            p.addProperty("seit", x.seit().equals(Instant.EPOCH) ? null : x.seit().toString());
            p.addProperty("rolle", rolleVon(g, personKonten(x.uuid())));
            a.add(p);
        }
        o.add("mitglieder", a);
        JsonArray e = new JsonArray();
        Instant jetzt = Instant.now();
        for (MetaNode n : g.getNodes(NodeType.META)) {
            if (n.getMetaKey().startsWith(M_EINLADUNG)) {
                try {
                    UUID u = UUID.fromString(n.getMetaKey().substring(M_EINLADUNG.length()));
                    Instant bis = Instant.parse(n.getMetaValue());
                    if (bis.isAfter(jetzt)) {
                        String name = lp.getUserManager().loadUser(u).join().getUsername();
                        JsonObject p = person(u, name == null ? u.toString() : name);
                        p.remove("uuid");
                        p.addProperty("bis", bis.toString());
                        e.add(p);
                    }
                } catch (RuntimeException ignoriert) {
                    // kaputter Eintrag: überspringen
                }
            }
        }
        o.add("einladungen", e);
        return o;
    }

    // ---------- Ändern ----------

    private void gruppeAendern(Group g) {
        lp.getGroupManager().saveGroup(g).join();
    }

    private static void metaSetzen(Group g, String key, String wert) {
        g.data().clear(NodeType.META.predicate(n -> n.getMetaKey().equals(key)));
        if (wert != null) {
            g.data().add(MetaNode.builder(key, wert).build());
        }
    }

    private void eintreten(UUID u, Group g) {
        lp.getUserManager().modifyUser(u, user -> {
            user.data().clear(NodeType.INHERITANCE.predicate(n -> n.getGroupName().startsWith(GRUPPE)));
            user.data().clear(NodeType.META.predicate(n -> n.getMetaKey().equals(M_SEIT)));
            user.data().add(InheritanceNode.builder(g.getName()).build());
            user.data().add(MetaNode.builder(M_SEIT, Instant.now().toString()).build());
        }).join();
    }

    private void austreten(UUID u, Group g) {
        lp.getUserManager().modifyUser(u, user -> {
            user.data().clear(NodeType.INHERITANCE.predicate(n -> n.getGroupName().equals(g.getName())));
            user.data().clear(NodeType.META.predicate(n -> n.getMetaKey().equals(M_SEIT)));
        }).join();
        if (meta(g, M_MOD + u) != null) {
            metaSetzen(g, M_MOD + u, null);
            gruppeAendern(g);
        }
    }

    /** nach einem Austritt: Leitung nachrücken lassen oder auflösen; liefert [neuer Leiter UUID oder null, aufgelöst] */
    private Object[] nachAustritt(Group g, List<UUID> weg) {
        List<Mitglied> rest = jePerson(mitglieder(g).stream().filter(x -> !weg.contains(x.uuid())).toList());
        if (rest.isEmpty()) {
            aufloesen(g);
            return new Object[] {null, true};
        }
        if (leitet(g, weg)) {
            Set<UUID> mods = new HashSet<>();
            rest.stream().map(Mitglied::uuid).filter(u -> MOD.equals(rolleVon(g, personKonten(u)))).forEach(mods::add);
            UUID neu = nachfolger(rest.stream().map(Mitglied::uuid).toList(), mods);
            modWeg(g, personKonten(neu));
            metaSetzen(g, M_LEITER, neu.toString());
            gruppeAendern(g);
            return new Object[] {neu, false};
        }
        return new Object[] {null, false};
    }

    private List<String> aufloesen(Group g) {
        List<String> namen = new ArrayList<>();
        List<Mitglied> alle = mitglieder(g);
        jePerson(alle).forEach(m -> namen.add(m.name()));
        for (Mitglied m : alle) {
            austreten(m.uuid(), g);
        }
        lp.getGroupManager().deleteGroup(g).join();
        plugin.getLogger().info("Clan/Team: " + kuerzelVon(g) + " aufgelöst" + (namen.isEmpty() ? "" : " (" + String.join(", ", namen) + ")"));
        return namen;
    }

    // ---------- API ----------

    /** erstes Konto der Person (Java vor Bedrock); gleicht dabei ein neues zweites Konto an den Clan an */
    private String[] konto(String discord) throws DiscordWhitelist.ApiFehler {
        List<String[]> k = konten.alle(discord);
        if (k.isEmpty()) {
            throw new DiscordWhitelist.ApiFehler(404, "konto");
        }
        angleichen(discord);
        return k.get(0);
    }

    private static String von(String s) throws DiscordWhitelist.ApiFehler {
        if (s == null || !s.matches("\\d{5,25}")) {
            throw new DiscordWhitelist.ApiFehler(400, "von");
        }
        return s;
    }

    private static String feld(JsonObject o, String f) {
        return o != null && o.has(f) && o.get(f).isJsonPrimitive() ? o.get(f).getAsString() : null;
    }

    private static DiscordWhitelist.ApiFehler gesperrt(String grund) {
        DiscordWhitelist.ApiFehler f = new DiscordWhitelist.ApiFehler(422, "gesperrt");
        f.extra.addProperty("grund", grund);
        return f;
    }

    /** volle Prüfung wie bei der Gründung (ohne „im-clan“); liefert das normierte Kürzel */
    private String pruefen(String kuerzelRoh, String name, String farbe) throws DiscordWhitelist.ApiFehler {
        String k = pruefen(kuerzelRoh, name, farbe, null);
        farbeFrei(farbe, null);
        return k;
    }

    /** 409 farbe-vergeben mit „besitzer“, wenn die Farbe neu nicht gewählt werden darf; Altbestand wird nie geändert */
    private void farbeFrei(String farbe, String eigenes) throws DiscordWhitelist.ApiFehler {
        Map<String, String> teamFarben = new LinkedHashMap<>();
        for (Group g : clanGruppen()) {
            String f = meta(g, M_FARBE);
            if (f != null) {
                teamFarben.put(kuerzelVon(g), f);
            }
        }
        String besitzer = farbBesitzer(farbe, teamFarben, eigenes);
        if (besitzer != null) {
            DiscordWhitelist.ApiFehler fehler = new DiscordWhitelist.ApiFehler(409, "farbe-vergeben");
            fehler.extra.addProperty("besitzer", besitzer);
            throw fehler;
        }
    }

    /** wie oben; {@code ausser} = eigene Gruppe, die beim „Kürzel vergeben?“ nicht zählt (Kürzel-Umzug durch einen Admin) */
    private String pruefen(String kuerzelRoh, String name, String farbe, Group ausser) throws DiscordWhitelist.ApiFehler {
        String k = kuerzelRoh == null ? null : kuerzelRoh.strip().toUpperCase(Locale.ROOT);
        String n = nameNormieren(name);
        String fehler = formatFehler(k, n, farbe);
        if (fehler != null) {
            throw new DiscordWhitelist.ApiFehler(400, fehler);
        }
        // Sperrliste nur fürs Kürzel; für den Namen Wortliste + Amts-Nachahmung (Leitung 01.11.)
        String grund = sperrGrund(k, sperrliste, beleidigungen);
        if (grund == null) {
            grund = nameGrund(n, beleidigungen);
        }
        if (grund != null) {
            throw gesperrt(grund);
        }
        String form = Namen.grundform(k);
        for (Group g : clanGruppen()) {
            if (Namen.grundform(kuerzelVon(g)).equals(form) && (ausser == null || !g.getName().equals(ausser.getName()))) {
                throw new DiscordWhitelist.ApiFehler(409, "kuerzel-vergeben");
            }
        }
        // Nachahmung: Name oder Nick eines bekannten Spielers
        Set<String> bekannt = new HashSet<>();
        try {
            bekannt.addAll(Bukkit.getScheduler().callSyncMethod(plugin, () -> {
                Set<String> s = new HashSet<>();
                for (OfflinePlayer o : Bukkit.getOfflinePlayers()) {
                    if (o.getName() != null) {
                        s.add(Namen.grundform(o.getName()));
                    }
                }
                Bukkit.getOnlinePlayers().forEach(p -> s.add(Namen.grundform(p.getName())));
                return s;
            }).get(5, TimeUnit.SECONDS));
        } catch (Exception e) {
            plugin.getLogger().warning("Clan/Team: Spielernamen nicht lesbar: " + e);
        }
        lp.getUserManager().searchAll(NodeMatcher.metaKey("nick")).join().values()
                .forEach(c -> c.forEach(m -> bekannt.add(Namen.grundform(m.getMetaValue()))));
        if (bekannt.contains(form)) {
            throw gesperrt("nachahmung");
        }
        return k;
    }

    // ---------- Wer handelt? (Rollen, Admin) ----------

    /** Wer handelt: Admin (ohne Konto nötig) oder ein Konto mit Rolle im Clan (null = nicht im Clan) */
    private record Akteur(boolean admin, String[] konto, String rolle) {
        boolean verwaltet() {
            return admin || darfVerwalten(rolle);
        }
    }

    /**
     * Admin-Kennzeichnung (09.12.): {@code admin=1} (Query) bzw. {@code "admin": true} (Rumpf) und dann PFLICHT eine Discord-ID in {@code von}.
     * Ist {@code clans.admins} in der Konfiguration gefüllt, muss die ID dort stehen (sonst 403 kein-admin). Ohne Liste vertraut der Server dem
     * Bot (Schlüssel + IP); der Bot lässt nur is_admin() durch und das Admin-Protokoll steht im Admin-Kanal und im Server-Log.
     */
    private boolean istAdmin(Map<String, String> q, JsonObject rumpf, String von) throws DiscordWhitelist.ApiFehler {
        boolean flag = "1".equals(q.get("admin")) || (rumpf != null && rumpf.has("admin") && rumpf.get("admin").isJsonPrimitive()
                && rumpf.get("admin").getAsJsonPrimitive().isBoolean() && rumpf.get("admin").getAsBoolean());
        if (!flag) {
            return false;
        }
        von(von);
        if (!admins.isEmpty() && !admins.contains(von)) {
            throw new DiscordWhitelist.ApiFehler(403, "kein-admin");
        }
        return true;
    }

    private Akteur akteur(Group g, String von, boolean admin) throws DiscordWhitelist.ApiFehler {
        von(von);
        if (admin) {
            return new Akteur(true, null, null);
        }
        String[] k = konto(von);
        List<UUID> us = uuids(von);
        Group eigener = clanVonPerson(us);
        String rolle = eigener != null && eigener.getName().equals(g.getName()) ? rolleVon(g, us) : null;
        return new Akteur(false, k, rolle);
    }

    private void adminLog(Akteur a, String von, String text) {
        if (a.admin()) {
            plugin.getLogger().info("Clan/Team: [ADMIN Discord " + von + "] " + text);
        }
    }

    /** alle Konten der Person, wenn sie in diesem Clan ist; sonst 404 kein-mitglied */
    private List<UUID> mitgliedVon(Group g, String discord) throws DiscordWhitelist.ApiFehler {
        konto(von(discord));
        List<UUID> us = uuids(discord);
        Group dessen = clanVonPerson(us);
        if (dessen == null || !dessen.getName().equals(g.getName())) {
            throw new DiscordWhitelist.ApiFehler(404, "kein-mitglied");
        }
        return us;
    }

    /** Beitritt ausführen (Einladung oder Admin) mit allen Konten der Person: alten Clan verlassen, eintreten, Antwort bauen */
    private Antwort beitreten(Group g, List<UUID> us, String name, String hinweis) {
        Group alt = clanVonPerson(us);
        String verlassen = null;
        String aufgeloest = null;
        if (alt != null && !alt.getName().equals(g.getName())) {
            verlassen = kuerzelVon(alt);
            us.forEach(u -> austreten(u, alt));
            if ((Boolean) nachAustritt(alt, us)[1]) {
                aufgeloest = verlassen;
            }
        }
        einladungenWeg(g, us);
        us.forEach(u -> eintreten(u, g));
        plugin.getLogger().info("Clan/Team: " + name + " → " + kuerzelVon(g) + (verlassen == null ? "" : " (vorher " + verlassen + ")") + hinweis);
        JsonObject o = new JsonObject();
        o.add("clan", clanJson(g));
        o.addProperty("verlassen", verlassen);
        o.addProperty("aufgeloest", aufgeloest);
        return new Antwort(200, o);
    }

    /** Kürzel ändern (nur Admin): neue Gruppe mit allen Metas und neuem Präfix, Mitglieder umziehen, alte Gruppe löschen */
    private Group kuerzelAendern(Group alt, String neu) {
        List<Mitglied> m = mitglieder(alt);
        Group g = lp.getGroupManager().createAndLoadGroup(gruppe(neu)).join();
        for (MetaNode n : alt.getNodes(NodeType.META)) {
            if (n.getMetaKey().startsWith("clan.") && !n.getMetaKey().equals(M_SEIT)) {
                metaSetzen(g, n.getMetaKey(), n.getMetaValue());
            }
        }
        g.data().add(PrefixNode.builder(praefix(neu, meta(g, M_FARBE)), 100).build());
        gruppeAendern(g);
        for (Mitglied x : m) {
            lp.getUserManager().modifyUser(x.uuid(), user -> {
                user.data().clear(NodeType.INHERITANCE.predicate(n -> n.getGroupName().equals(alt.getName())));
                user.data().add(InheritanceNode.builder(g.getName()).build());
            }).join();
        }
        lp.getGroupManager().deleteGroup(alt).join();
        return g;
    }

    /** alle Anfragen nacheinander (Bot-Session 01.11.: Beitritt/Rauswurf, Gründungen mit gleicher Grundform, Leitung/Austritt dürfen sich nicht überschneiden) */
    synchronized Antwort anfrage(String methode, String pfad, Map<String, String> q, JsonObject rumpf) throws DiscordWhitelist.ApiFehler {
        if (!aktiv) {
            throw new DiscordWhitelist.ApiFehler(503, "clans");
        }
        String[] teile = pfad.substring(1).split("/");   // clans, <K>, mitglieder, <id>
        int n = teile.length;
        if (methode.equals("GET") && n == 1) {
            JsonArray a = new JsonArray();
            clanGruppen().forEach(g -> a.add(clanJson(g)));
            JsonObject o = new JsonObject();
            o.add("clans", a);
            return new Antwort(200, o);
        }
        if (methode.equals("GET") && n == 2 && teile[1].equals("pruefen")) {
            String k = pruefen(q.get("kuerzel"), q.get("name"), q.get("farbe"));
            JsonObject o = new JsonObject();
            o.addProperty("ok", true);
            o.addProperty("kuerzel", k);
            o.addProperty("name", nameNormieren(q.get("name")));
            return new Antwort(200, o);
        }
        if (methode.equals("GET") && n == 3 && teile[1].equals("von")) {
            String d = von(teile[2]);
            konto(d);
            List<UUID> us = uuids(d);
            Group g = clanVonPerson(us);
            JsonObject o = new JsonObject();
            o.add("clan", g == null ? JsonNull.INSTANCE : clanJson(g));
            JsonArray e = new JsonArray();
            Instant jetzt = Instant.now();
            for (Group c : clanGruppen()) {
                String bis = us.stream().map(u -> meta(c, M_EINLADUNG + u)).filter(x -> x != null && istGueltig(x, jetzt)).findFirst().orElse(null);
                try {
                    if (bis != null) {
                        JsonObject x = new JsonObject();
                        x.addProperty("kuerzel", kuerzelVon(c));
                        x.addProperty("name", meta(c, M_NAME));
                        x.addProperty("farbe", meta(c, M_FARBE));
                        x.addProperty("bis", bis);
                        e.add(x);
                    }
                } catch (RuntimeException ignoriert) {
                    // kaputter Eintrag
                }
            }
            o.add("einladungen", e);
            return new Antwort(200, o);
        }
        if (methode.equals("DELETE") && n == 3 && teile[1].equals("von")) {
            // DSGVO-Löschen (Leitung 01.11.): Person aus ihrem Clan (Nachfolge/Auflösung wie beim Austritt) und aus allen offenen Einladungen
            String d = von(teile[2]);
            String[] k = konto(d);
            List<UUID> us = uuids(d);
            Group g = clanVonPerson(us);
            JsonObject o = new JsonObject();
            o.addProperty("clan", g == null ? null : kuerzelVon(g));
            boolean weg = false;
            String neuerLeiter = null;
            if (g != null) {
                us.forEach(u -> austreten(u, g));
                Object[] folge = nachAustritt(g, us);
                weg = (Boolean) folge[1];
                neuerLeiter = folge[0] == null ? null : konten.discordVon((UUID) folge[0]);
            }
            int einladungen = 0;
            for (Group c : clanGruppen()) {
                if (einladungenWeg(c, us)) {
                    einladungen++;
                }
            }
            plugin.getLogger().info("Clan/Team: " + k[1] + " gelöscht (DSGVO)" + (g == null ? "" : ", aus " + kuerzelVon(g)) + ", Einladungen " + einladungen);
            o.addProperty("neuer_leiter", neuerLeiter);
            o.addProperty("aufgeloest", weg);
            o.addProperty("einladungen_entfernt", einladungen);
            return new Antwort(200, o);
        }
        if (methode.equals("GET") && n == 2) {
            return new Antwort(200, clanJson(gruppeHolen(teile[1])));
        }
        if (methode.equals("POST") && n == 1) {
            String d = von(feld(rumpf, "von"));
            String[] k = konto(d);
            UUID u = UUID.fromString(k[0]);
            String kuerzel = pruefen(feld(rumpf, "kuerzel"), feld(rumpf, "name"), feld(rumpf, "farbe"));
            Group alt = clanVonPerson(uuids(d));
            if (alt != null) {
                DiscordWhitelist.ApiFehler f = new DiscordWhitelist.ApiFehler(409, "im-clan");
                f.extra.addProperty("clan", kuerzelVon(alt));
                throw f;
            }
            Group g = lp.getGroupManager().createAndLoadGroup(gruppe(kuerzel)).join();
            String farbe = feld(rumpf, "farbe");
            g.data().add(PrefixNode.builder(praefix(kuerzel, farbe), 100).build());
            metaSetzen(g, M_NAME, nameNormieren(feld(rumpf, "name")));
            metaSetzen(g, M_FARBE, farbe);
            metaSetzen(g, M_LEITER, u.toString());
            metaSetzen(g, M_GEGRUENDET, Instant.now().toString());
            gruppeAendern(g);
            uuids(d).forEach(x -> eintreten(x, g));
            plugin.getLogger().info("Clan/Team: +" + kuerzel + " von " + k[1]);
            return new Antwort(201, clanJson(g));
        }
        if (n >= 3 && teile[2].equals("einladungen")) {
            Group g = gruppeHolen(teile[1]);
            if (methode.equals("POST") && n == 3) {
                String d = von(feld(rumpf, "von"));
                Akteur wer = akteur(g, d, istAdmin(q, rumpf, d));
                if (!wer.verwaltet()) {
                    throw new DiscordWhitelist.ApiFehler(403, "kein-recht");
                }
                String an = von(feld(rumpf, "an"));
                if (an.equals(d)) {
                    throw new DiscordWhitelist.ApiFehler(400, "selbst");
                }
                String[] ziel = konto(an);
                List<UUID> zielKonten = uuids(an);
                Group dessen = clanVonPerson(zielKonten);
                if (dessen != null && dessen.getName().equals(g.getName())) {
                    throw new DiscordWhitelist.ApiFehler(409, "schon-mitglied");
                }
                Instant jetztE = Instant.now();
                long offen = g.getNodes(NodeType.META).stream().filter(x -> x.getMetaKey().startsWith(M_EINLADUNG)
                        && zielKonten.stream().noneMatch(z -> x.getMetaKey().equals(M_EINLADUNG + z)) && istGueltig(x.getMetaValue(), jetztE)).count();
                if (offen >= MAX_EINLADUNGEN) {
                    throw new DiscordWhitelist.ApiFehler(409, "einladungen-voll");
                }
                Instant bis = Instant.now().plus(Duration.ofDays(einladungTage));
                einladungenWeg(g, zielKonten);
                metaSetzen(g, M_EINLADUNG + ziel[0], bis.toString());
                gruppeAendern(g);
                plugin.getLogger().info("Clan/Team: " + kuerzelVon(g) + " lädt " + ziel[1] + " ein");
                adminLog(wer, d, kuerzelVon(g) + ": Einladung an " + ziel[1]);
                JsonObject o = new JsonObject();
                JsonObject p = new JsonObject();
                p.addProperty("discord", an);
                p.addProperty("name", ziel[1]);
                o.add("an", p);
                o.addProperty("bis", bis.toString());
                o.addProperty("kuerzel", kuerzelVon(g));
                o.addProperty("name", meta(g, M_NAME));
                o.addProperty("farbe", meta(g, M_FARBE));
                return new Antwort(200, o);
            }
            if (methode.equals("DELETE") && n == 4) {
                String d = von(q.get("von"));
                String ziel = von(teile[3]);
                Akteur wer = akteur(g, d, istAdmin(q, null, d));
                if (!(d.equals(ziel) || wer.verwaltet())) {
                    throw new DiscordWhitelist.ApiFehler(403, "kein-recht");
                }
                if (einladungenWeg(g, uuids(ziel))) {
                    adminLog(wer, d, kuerzelVon(g) + ": Einladung an " + konten.alle(ziel).get(0)[1] + " zurückgezogen");
                }
                return new Antwort(200, new JsonObject());
            }
        }
        if (n >= 3 && teile[2].equals("mitglieder")) {
            Group g = gruppeHolen(teile[1]);
            if (methode.equals("POST") && n == 3) {
                String d = von(feld(rumpf, "von"));
                if (istAdmin(q, rumpf, d)) {
                    // Admin nimmt direkt auf (ohne Einladung; Whitelist-Pflicht bleibt über konto())
                    String an = von(feld(rumpf, "an"));
                    String[] ziel = konto(an);
                    return beitreten(g, uuids(an), ziel[1], " [ADMIN Discord " + d + "]");
                }
                String[] k = konto(d);
                List<UUID> us = uuids(d);
                if (!eingeladen(g, us, Instant.now())) {
                    throw new DiscordWhitelist.ApiFehler(403, "keine-einladung");
                }
                return beitreten(g, us, k[1], "");
            }
            if (methode.equals("DELETE") && n == 4) {
                String d = von(q.get("von"));
                String ziel = von(teile[3]);
                Akteur wer = akteur(g, d, istAdmin(q, null, d));
                String[] z = konto(ziel);
                boolean selbst = d.equals(ziel) && !wer.admin();
                List<UUID> zu = uuids(ziel);
                Group dessen = clanVonPerson(zu);
                if (dessen == null || !dessen.getName().equals(g.getName())) {
                    if (!selbst && !wer.verwaltet()) {
                        throw new DiscordWhitelist.ApiFehler(403, "kein-recht");
                    }
                    throw new DiscordWhitelist.ApiFehler(404, "kein-mitglied");
                }
                if (!selbst && !wer.admin() && !darfRauswerfen(wer.rolle(), rolleVon(g, zu))) {
                    throw new DiscordWhitelist.ApiFehler(403, "kein-recht");
                }
                adminLog(wer, d, kuerzelVon(g) + ": " + z[1] + " rausgeworfen");
                zu.forEach(u -> austreten(u, g));
                Object[] folge = nachAustritt(g, zu);
                plugin.getLogger().info("Clan/Team: " + z[1] + (selbst ? " verlässt " : " fliegt aus ") + kuerzelVon(g));
                JsonObject o = new JsonObject();
                boolean weg = (Boolean) folge[1];
                o.add("clan", weg ? JsonNull.INSTANCE : clanJson(g));
                String neuerLeiter = folge[0] == null ? null : konten.discordVon((UUID) folge[0]);
                o.addProperty("neuer_leiter", neuerLeiter);
                o.addProperty("aufgeloest", weg);
                return new Antwort(200, o);
            }
        }
        if (methode.equals("PUT") && n == 3 && teile[2].equals("leiter")) {
            Group g = gruppeHolen(teile[1]);
            String d = von(feld(rumpf, "von"));
            Akteur wer = akteur(g, d, istAdmin(q, rumpf, d));
            if (!wer.admin() && !LEITER.equals(wer.rolle())) {
                throw new DiscordWhitelist.ApiFehler(403, "kein-leiter");
            }
            List<UUID> neu = mitgliedVon(g, feld(rumpf, "an"));
            modWeg(g, neu);   // wer Leiter wird, ist kein Mod mehr; der alte Leiter wird normales Mitglied
            metaSetzen(g, M_LEITER, neu.get(0).toString());
            gruppeAendern(g);
            plugin.getLogger().info("Clan/Team: " + kuerzelVon(g) + " Leitung → " + konto(feld(rumpf, "an"))[1]);
            adminLog(wer, d, kuerzelVon(g) + ": Leitung gesetzt");
            return new Antwort(200, clanJson(g));
        }
        if (n == 4 && teile[2].equals("mods") && (methode.equals("PUT") || methode.equals("DELETE"))) {
            // Mod ernennen/absetzen: nur Leiter (oder Admin)
            Group g = gruppeHolen(teile[1]);
            boolean ernennen = methode.equals("PUT");
            String d = von(ernennen ? feld(rumpf, "von") : q.get("von"));
            Akteur wer = akteur(g, d, istAdmin(q, ernennen ? rumpf : null, d));
            if (!wer.admin() && !LEITER.equals(wer.rolle())) {
                throw new DiscordWhitelist.ApiFehler(403, "kein-leiter");
            }
            List<UUID> ziel = mitgliedVon(g, teile[3]);
            if (leitet(g, ziel)) {
                throw new DiscordWhitelist.ApiFehler(400, "ist-leiter");
            }
            modWeg(g, ziel);
            if (ernennen) {
                metaSetzen(g, M_MOD + ziel.get(0), Instant.now().toString());
            }
            gruppeAendern(g);
            String zname = konto(teile[3])[1];
            plugin.getLogger().info("Clan/Team: " + kuerzelVon(g) + ": " + zname + (ernennen ? " ist jetzt Mod" : " ist kein Mod mehr"));
            adminLog(wer, d, kuerzelVon(g) + ": " + zname + (ernennen ? " zum Mod ernannt" : " als Mod abgesetzt"));
            return new Antwort(200, clanJson(g));
        }
        if (methode.equals("PATCH") && n == 2) {
            // Name/Farbe: Leiter, Mod oder Admin; Kürzel: nur Admin
            Group g = gruppeHolen(teile[1]);
            String d = von(feld(rumpf, "von"));
            Akteur wer = akteur(g, d, istAdmin(q, rumpf, d));
            if (!wer.verwaltet()) {
                throw new DiscordWhitelist.ApiFehler(403, "kein-recht");
            }
            String neuName = feld(rumpf, "name");
            String neuFarbe = feld(rumpf, "farbe");
            String neuKuerzel = feld(rumpf, "kuerzel");
            if (neuName == null && neuFarbe == null && neuKuerzel == null) {
                throw new DiscordWhitelist.ApiFehler(400, "leer");
            }
            if (neuKuerzel != null && !wer.admin()) {
                throw new DiscordWhitelist.ApiFehler(403, "kein-recht");
            }
            String alt = kuerzelVon(g);
            String name = neuName == null ? meta(g, M_NAME) : nameNormieren(neuName);
            String farbe = neuFarbe == null ? meta(g, M_FARBE) : neuFarbe;
            String fehler = formatFehler(alt, name, farbe);
            if (fehler != null) {
                throw new DiscordWhitelist.ApiFehler(400, fehler);
            }
            if (neuName != null) {
                String grund = nameGrund(name, beleidigungen);
                if (grund != null) {
                    throw gesperrt(grund);
                }
            }
            if (!farbe.equals(meta(g, M_FARBE))) {
                farbeFrei(farbe, alt);   // nur beim Wechsel: wer eine doppelte Farbe oder Rot schon hat, behält sie
            }
            if (neuKuerzel != null && !neuKuerzel.strip().toUpperCase(Locale.ROOT).equals(alt)) {
                String k = pruefen(neuKuerzel, name, farbe, g);   // volle Prüfung wie bei der Gründung
                g = kuerzelAendern(g, k);
            }
            String k = kuerzelVon(g);
            metaSetzen(g, M_NAME, name);
            metaSetzen(g, M_FARBE, farbe);
            g.data().clear(NodeType.PREFIX.predicate(x -> x.getPriority() == 100));
            g.data().add(PrefixNode.builder(praefix(k, farbe), 100).build());
            gruppeAendern(g);
            plugin.getLogger().info("Clan/Team: " + alt + " geändert → " + k + " / " + name + " / " + farbe);
            adminLog(wer, d, alt + " geändert → " + k + " / " + name + " / " + farbe);
            return new Antwort(200, clanJson(g));
        }
        if (methode.equals("DELETE") && n == 2) {
            // Auflösen: Admin (admin=1, von Pflicht) oder der Leiter selbst
            Group g = gruppeHolen(teile[1]);
            String d = von(q.get("von"));
            Akteur wer = akteur(g, d, istAdmin(q, null, d));
            if (!wer.admin() && !LEITER.equals(wer.rolle())) {
                throw new DiscordWhitelist.ApiFehler(403, "kein-leiter");
            }
            String k = kuerzelVon(g);
            plugin.getLogger().info("Clan/Team: " + k + " gelöscht von " + (wer.admin() ? "Admin Discord " + d : wer.konto()[1]));
            List<String> namen = aufloesen(g);
            adminLog(wer, d, k + " gelöscht (" + String.join(", ", namen) + ")");
            JsonObject o = new JsonObject();
            o.addProperty("aufgeloest", k);
            JsonArray a2 = new JsonArray();
            namen.forEach(a2::add);
            o.add("mitglieder", a2);
            return new Antwort(200, o);
        }
        throw new DiscordWhitelist.ApiFehler(404, "pfad");
    }
}
