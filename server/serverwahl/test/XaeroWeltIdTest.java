package de.grahl.serverwahl;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.event.player.PlayerChangedWorldEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerRegisterChannelEvent;

/** Xaero-Welt-ID: beim Beitritt und nach jedem Weltwechsel, im Nether nie (Pascal 05.12.: Karte nach dem Nether weg). Aufruf: test/test.sh */
public final class XaeroWeltIdTest {

    private static final String WM = "xaeroworldmap:main";
    private static final String MM = "xaerominimap:main";
    private static int fehler;

    /** Spieler mit änderbarer Welt; merkt sich, was ihm geschickt wurde */
    private static final class Spieler {
        World welt;
        boolean online = true;
        Set<String> kanaele = Set.of(WM, MM);
        final List<String> post = new ArrayList<>();
        final Player p = (Player) Proxy.newProxyInstance(Player.class.getClassLoader(), new Class<?>[] {Player.class}, (selbst, m, a) -> {
            switch (m.getName()) {
                case "getWorld":
                    return welt;
                case "isOnline":
                    return online;
                case "getListeningPluginChannels":
                    return kanaele;
                case "sendPluginMessage":
                    java.nio.ByteBuffer b = java.nio.ByteBuffer.wrap((byte[]) a[2]);
                    post.add(a[1] + " " + b.get() + " " + b.getInt());
                    return null;
                default:
                    throw new UnsupportedOperationException(m.getName());
            }
        });

        Spieler(World welt) {
            this.welt = welt;
        }
    }

    private static World welt(World.Environment art) {
        return (World) Proxy.newProxyInstance(World.class.getClassLoader(), new Class<?>[] {World.class}, (selbst, m, a) -> {
            if (m.getName().equals("getEnvironment")) {
                return art;
            }
            throw new UnsupportedOperationException(m.getName());
        });
    }

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = ist.equals(soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    @SuppressWarnings("removal")
    public static void main(String[] args) {
        World oben = welt(World.Environment.NORMAL);
        World nether = welt(World.Environment.NETHER);
        World end = welt(World.Environment.THE_END);
        List<Runnable> spaeter = new ArrayList<>();
        XaeroWeltId xaero = new XaeroWeltId(null, (aufgabe, ticks) -> spaeter.add(aufgabe));
        xaero.laden(26120501);
        Runnable ablaufen = () -> {
            List<Runnable> jetzt = new ArrayList<>(spaeter);
            spaeter.clear();
            jetzt.forEach(Runnable::run);
        };
        List<String> beide = List.of(WM + " 0 26120501", MM + " 0 26120501");

        // Kanal-Anmeldung
        Spieler s = new Spieler(oben);
        xaero.beiKanalAnmeldung(new PlayerRegisterChannelEvent(s.p, WM));
        pruefe("Anmeldung in der Oberwelt: ID für diesen Kanal", s.post, List.of(WM + " 0 26120501"));
        s.post.clear();
        xaero.beiKanalAnmeldung(new PlayerRegisterChannelEvent(s.p, "minecraft:brand"));
        pruefe("fremder Kanal: nichts", s.post, List.of());
        s.welt = nether;
        xaero.beiKanalAnmeldung(new PlayerRegisterChannelEvent(s.p, WM));
        pruefe("Anmeldung im Nether: nichts", s.post, List.of());

        // Beitritt
        s = new Spieler(oben);
        xaero.beimBeitritt(new PlayerJoinEvent(s.p, (net.kyori.adventure.text.Component) null));
        ablaufen.run();
        pruefe("Beitritt in der Oberwelt: beide Kanäle", s.post, beide);
        s = new Spieler(nether);
        xaero.beimBeitritt(new PlayerJoinEvent(s.p, (net.kyori.adventure.text.Component) null));
        ablaufen.run();
        pruefe("Beitritt im Nether: nichts", s.post, List.of());

        // Weltwechsel
        s = new Spieler(oben);
        xaero.beimWeltwechsel(new PlayerChangedWorldEvent(s.p, nether));
        pruefe("zurück aus dem Nether: sofort beide", s.post, beide);
        s.post.clear();
        ablaufen.run();
        pruefe("zurück aus dem Nether: nach einer Sekunde noch einmal", s.post, beide);
        s = new Spieler(nether);
        xaero.beimWeltwechsel(new PlayerChangedWorldEvent(s.p, oben));
        ablaufen.run();
        pruefe("in den Nether: nichts", s.post, List.of());
        s = new Spieler(end);
        xaero.beimWeltwechsel(new PlayerChangedWorldEvent(s.p, oben));
        ablaufen.run();
        pruefe("ins End: ID, sofort und nach einer Sekunde", s.post.size(), 4);

        // Wechsel in den Nether, bevor die verzögerte Sendung läuft
        s = new Spieler(oben);
        xaero.beimWeltwechsel(new PlayerChangedWorldEvent(s.p, nether));
        s.post.clear();
        s.welt = nether;
        ablaufen.run();
        pruefe("schon wieder im Nether: verzögerte Sendung entfällt", s.post, List.of());

        s = new Spieler(oben);
        xaero.beimBeitritt(new PlayerJoinEvent(s.p, (net.kyori.adventure.text.Component) null));
        s.online = false;
        ablaufen.run();
        pruefe("vorher gegangen: nichts", s.post, List.of());

        s = new Spieler(oben);
        s.kanaele = Set.of();
        xaero.beimWeltwechsel(new PlayerChangedWorldEvent(s.p, nether));
        ablaufen.run();
        pruefe("ohne Xaero: nichts", s.post, List.of());

        xaero.laden(0);
        s = new Spieler(oben);
        xaero.beiKanalAnmeldung(new PlayerRegisterChannelEvent(s.p, WM));
        xaero.beimBeitritt(new PlayerJoinEvent(s.p, (net.kyori.adventure.text.Component) null));
        xaero.beimWeltwechsel(new PlayerChangedWorldEvent(s.p, nether));
        ablaufen.run();
        pruefe("xaero-welt-id 0: aus", s.post, List.of());

        if (fehler > 0) {
            throw new AssertionError(fehler + " Fehler");
        }
        System.out.println("XaeroWeltIdTest ok");
    }
}
