package de.grahl.serverwahl;

import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.logging.Logger;
import org.bukkit.entity.Player;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;

/** Stille Mod-Übersicht (Pascal 06.12.): Einordnung der Kanäle und die Dateien. Aufruf: test/test.sh */
public final class ModKanaeleTest {

    private static int fehler;

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = ist.equals(soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    private static final class Spieler {
        final String name;
        final UUID uuid = UUID.randomUUID();
        Set<String> kanaele;
        String brand = "fabric";
        boolean online = true;
        final Player p;

        Spieler(String name, Set<String> kanaele) {
            this.name = name;
            this.kanaele = kanaele;
            this.p = (Player) Proxy.newProxyInstance(Player.class.getClassLoader(), new Class<?>[] {Player.class}, (selbst, m, a) -> {
                switch (m.getName()) {
                    case "getName":
                        return this.name;
                    case "getUniqueId":
                        return uuid;
                    case "getClientBrandName":
                        return brand;
                    case "getListeningPluginChannels":
                        return this.kanaele;
                    case "isOnline":
                        return online;
                    default:
                        throw new UnsupportedOperationException(m.getName());
                }
            });
        }
    }

    private static List<String> zeilen(Path d) throws Exception {
        Path f = d.resolve(ModKanaele.LOG);
        return Files.exists(f) ? Files.readAllLines(f, StandardCharsets.UTF_8) : List.of();
    }

    @SuppressWarnings("removal")
    public static void main(String[] args) throws Exception {
        Set<String> pack = Set.of("minecraft:brand", "minecraft:register", "fabric:registry/sync", "c:version",
                "xaeroworldmap:main", "xaerominimap:main", "voicechat:secret", "voicechat:update_state", "BungeeCord");
        pruefe("Pack-Kanäle: nichts Auffälliges", ModKanaele.einordnen(pack).leer(), true);
        var lito = ModKanaele.einordnen(Set.of("minecraft:brand", "servux:litematics", "voicechat:secret"));
        pruefe("servux:litematics erkannt", lito.erkannt(), List.of("Litematica / MiniHUD / Tweakeroo (Servux) (servux:litematics)"));
        pruefe("servux: nichts unbekannt", lito.unbekannt(), List.of());
        var gem = ModKanaele.einordnen(Set.of("servux:litematics", "servux:structures", "MiniHUD:foo", "irgendwas:neu"));
        pruefe("mehrere Kanäle einer Mod in einer Angabe, Großschreibung egal", gem.erkannt(),
                List.of("MiniHUD (MiniHUD:foo)", "Litematica / MiniHUD / Tweakeroo (Servux) (servux:litematics, servux:structures)"));
        pruefe("unbekannter Namensraum", gem.unbekannt(), List.of("irgendwas:neu"));
        pruefe("Namensraum ohne Doppelpunkt zählt nicht", ModKanaele.namensraum("BungeeCord"), "");

        Path d = Files.createTempDirectory("modkanaele");
        List<Runnable> spaeter = new ArrayList<>();
        ModKanaele mk = new ModKanaele(d, (a, t) -> spaeter.add(a), () -> LocalDateTime.of(2026, 12, 6, 15, 0, 0), Logger.getAnonymousLogger());
        Runnable ablaufen = () -> {
            List<Runnable> jetzt = new ArrayList<>(spaeter);
            spaeter.clear();
            jetzt.forEach(Runnable::run);
        };

        Spieler a = new Spieler("Alpha", new TreeSet<>(Set.of("minecraft:brand", "servux:litematics", "voicechat:secret")));
        Spieler b = new Spieler("Beta", new TreeSet<>(pack));
        Spieler c = new Spieler("Gamma", new TreeSet<>(Set.of("irgendwas:neu")));
        c.brand = null;
        for (Spieler s : List.of(a, b, c)) {
            mk.beimBeitritt(new PlayerJoinEvent(s.p, (net.kyori.adventure.text.Component) null));
        }
        pruefe("vor Ablauf der Wartezeit nichts", zeilen(d).size(), 0);
        ablaufen.run();
        List<String> z = zeilen(d);
        pruefe("drei Zeilen", z.size(), 3);
        pruefe("Zeile mit Zeit, Name, UUID, Brand",
                z.get(0).startsWith("2026-12-06 15:00:00 | Alpha | " + a.uuid + " | brand=fabric | erkannt: Litematica / MiniHUD / Tweakeroo (Servux) (servux:litematics) | unbekannt: - | alle(3): "), true);
        pruefe("Pack-Spieler: nichts erkannt", z.get(1).contains("| erkannt: - | unbekannt: - |"), true);
        pruefe("ohne Brand: ?", z.get(2).contains("brand=? |"), true);
        String u = Files.readString(d.resolve(ModKanaele.UEBERSICHT), StandardCharsets.UTF_8);
        pruefe("Übersicht nennt Alpha mit Mod", u.contains("Alpha") && u.contains("Litematica / MiniHUD / Tweakeroo (Servux)"), true);
        pruefe("Übersicht nennt Gamma als unbekannt", u.contains("irgendwas:neu"), true);
        pruefe("Übersicht: Beta ohne Auffälligkeit", u.contains("Ohne Auffälligkeit: 1") && u.contains("Beta"), true);
        pruefe("keine IP-artigen Angaben in der Logdatei", String.join("\n", z).matches("(?s).*\\d+\\.\\d+\\.\\d+\\.\\d+.*"), false);

        // Verlassen ohne Änderung: kein Nachtrag; mit neuen Kanälen: Nachtrag
        mk.beimVerlassen(new PlayerQuitEvent(b.p, (net.kyori.adventure.text.Component) null, PlayerQuitEvent.QuitReason.DISCONNECTED));
        pruefe("Verlassen ohne Änderung: kein Nachtrag", zeilen(d).size(), 3);
        a.kanaele = new TreeSet<>(Set.of("minecraft:brand", "servux:litematics", "syncmatica:main"));
        mk.beimVerlassen(new PlayerQuitEvent(a.p, (net.kyori.adventure.text.Component) null, PlayerQuitEvent.QuitReason.DISCONNECTED));
        z = zeilen(d);
        pruefe("Verlassen mit neuem Kanal: Nachtrag", z.size() == 4 && z.get(3).endsWith("(Nachtrag beim Verlassen)") && z.get(3).contains("Syncmatica (Litematica)"), true);
        u = Files.readString(d.resolve(ModKanaele.UEBERSICHT), StandardCharsets.UTF_8);
        pruefe("Übersicht je Spieler nur einmal", u.split("Alpha", -1).length - 1, 1);

        // vorher gegangen und ausgeschaltet
        Spieler e = new Spieler("Epsilon", new TreeSet<>(Set.of("servux:litematics")));
        mk.beimBeitritt(new PlayerJoinEvent(e.p, (net.kyori.adventure.text.Component) null));
        e.online = false;
        ablaufen.run();
        pruefe("vorher gegangen: kein Eintrag", zeilen(d).size(), 4);
        mk.laden(false);
        Spieler f = new Spieler("Phi", new TreeSet<>(Set.of("servux:litematics")));
        mk.beimBeitritt(new PlayerJoinEvent(f.p, (net.kyori.adventure.text.Component) null));
        ablaufen.run();
        pruefe("ausgeschaltet: kein Eintrag", zeilen(d).size(), 4);

        // 30 Tage: alte Zeilen und Spieler, die so lange nicht da waren, fallen aus Log und Übersicht
        LocalDateTime[] uhr = {LocalDateTime.of(2026, 12, 6, 15, 0, 0)};
        Path d2 = Files.createTempDirectory("modkanaele2");
        Files.write(d2.resolve(ModKanaele.LOG), List.of(
                "2026-10-20 10:00:00 | Alt | " + UUID.randomUUID() + " | brand=fabric | erkannt: Litematica (servux:litematics) | unbekannt: - | alle(1): servux:litematics",
                "2026-11-06 14:59:59 | Grenze | " + UUID.randomUUID() + " | brand=fabric | erkannt: - | unbekannt: - | alle(0): ",
                "2026-11-06 15:00:00 | Knapp | " + UUID.randomUUID() + " | brand=fabric | erkannt: - | unbekannt: - | alle(0): ",
                "kaputte Zeile"), StandardCharsets.UTF_8);
        List<Runnable> sp2 = new ArrayList<>();
        ModKanaele m2 = new ModKanaele(d2, (a2, t2) -> sp2.add(a2), () -> uhr[0], Logger.getAnonymousLogger());
        m2.laden(true);
        pruefe("Aufräumen beim Start ist eingeplant", sp2.size(), 1);
        sp2.get(0).run();
        List<String> z2 = zeilen(d2);
        pruefe("30 Tage: nur ältere Zeilen weg, nicht lesbare bleibt", z2.stream().map(x -> x.contains(" | ") ? x.split(" \\| ")[1] : x).toList(), List.of("Knapp", "kaputte Zeile"));
        String u2 = Files.readString(d2.resolve(ModKanaele.UEBERSICHT), StandardCharsets.UTF_8);
        pruefe("Übersicht ohne den alten Spieler", u2.contains("Alt") || u2.contains("Grenze"), false);
        pruefe("Übersicht mit dem knappen Spieler", u2.contains("Knapp"), true);
        uhr[0] = uhr[0].plusDays(31);
        m2.aufraeumen();
        pruefe("31 Tage später: alles weg außer der kaputten Zeile", zeilen(d2), List.of("kaputte Zeile"));
        pruefe("31 Tage später: Übersicht leer", Files.readString(d2.resolve(ModKanaele.UEBERSICHT), StandardCharsets.UTF_8).contains("Knapp"), false);

        if (fehler > 0) {
            throw new AssertionError(fehler + " Fehler");
        }
        System.out.println("ModKanaeleTest ok");
    }
}
