package de.grahl.serverwahl;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.bukkit.GameMode;
import org.bukkit.World;
import org.bukkit.attribute.AttributeInstance;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.entity.EnderDragon;
import org.bukkit.entity.Player;

/**
 * Enderdrache skaliert mit der Spielerzahl (Pascal 07.12.): 200 Lebenspunkte + 100 je weiterem Spieler im End, sinkt nie,
 * die aktuelle Gesundheit wird anteilig mitgenommen. Aufruf: test/test.sh <paper-ordner>
 */
public final class DrachenStaerkeTest {

    private static int fehler;

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = java.util.Objects.equals(ist, soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    @SuppressWarnings("unchecked")
    private static <T> T schein(Class<T> art, java.lang.reflect.InvocationHandler h) {
        return (T) Proxy.newProxyInstance(art.getClassLoader(), new Class<?>[] {art}, h);
    }

    private static final class Drache {
        double basis = 200;
        double leben = 200;
        double deckel = 10000;
        boolean tot;
        EnderDragon.Phase phase = EnderDragon.Phase.CIRCLING;
        final EnderDragon d;
        final AttributeInstance a;
        static final java.util.Map<EnderDragon, AttributeInstance> LEBEN = new java.util.IdentityHashMap<>();

        Drache() {
            a = schein(AttributeInstance.class, (s, m, arg) -> {
                switch (m.getName()) {
                    case "getBaseValue":
                        return basis;
                    case "setBaseValue":
                        basis = (Double) arg[0];
                        return null;
                    case "getValue":
                        return Math.min(basis, deckel);
                    default:
                        throw new UnsupportedOperationException(m.getName());
                }
            });
            d = schein(EnderDragon.class, (s, m, arg) -> {
                switch (m.getName()) {
                    case "getHealth":
                        return leben;
                    case "setHealth":
                        if ((Double) arg[0] > Math.min(basis, deckel)) {
                            throw new IllegalArgumentException("über dem Maximum");
                        }
                        leben = (Double) arg[0];
                        return null;
                    case "isDead":
                        return tot;
                    case "getPhase":
                        return phase;
                    default:
                        throw new UnsupportedOperationException(m.getName());
                }
            });
            LEBEN.put(d, a);
        }
    }

    private static final class Ende {
        final List<Player> spieler = new ArrayList<>();
        final List<EnderDragon> drachen = new ArrayList<>();
        final List<String> chat = new ArrayList<>();
        final World w;

        Ende(World.Environment umgebung) {
            UUID id = UUID.randomUUID();
            w = schein(World.class, (s, m, arg) -> {
                switch (m.getName()) {
                    case "getEnvironment":
                        return umgebung;
                    case "getUID":
                        return id;
                    case "getName":
                        return "ende";
                    case "getPlayers":
                        return spieler;
                    case "getEntitiesByClass":
                        return drachen;
                    default:
                        throw new UnsupportedOperationException(m.getName());
                }
            });
        }

        void dazu(int zahl, GameMode modus) {
            for (int i = 0; i < zahl; i++) {
                boolean erster = spieler.isEmpty();
                spieler.add(schein(Player.class, (s, m, arg) -> {
                    switch (m.getName()) {
                        case "getGameMode":
                            return modus;
                        case "sendMessage":
                            if (erster) {
                                chat.add(net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer.plainText()
                                        .serialize((net.kyori.adventure.text.Component) arg[0]));
                            }
                            return null;
                        case "equals":
                            return s == arg[0];
                        case "hashCode":
                            return System.identityHashCode(s);
                        default:
                            throw new UnsupportedOperationException(m.getName());
                    }
                }));
            }
        }
    }

    private static DrachenStaerke neu(boolean aktiv) {
        DrachenStaerke ds = new DrachenStaerke(java.util.logging.Logger.getAnonymousLogger(), Drache.LEBEN::get);
        YamlConfiguration c = new YamlConfiguration();
        c.set("aktiv", aktiv);
        ds.laden(c);
        return ds;
    }

    private static void sekunden(DrachenStaerke ds, Ende e, int n) {
        for (int i = 0; i < n; i++) {
            ds.takt(List.of(e.w));
        }
    }

    public static void main(String[] args) {
        DrachenStaerke ds = neu(true);
        Ende e = new Ende(World.Environment.THE_END);
        Drache d = new Drache();
        e.drachen.add(d.d);

        sekunden(ds, e, 10);
        pruefe("ohne Spieler bleibt er bei 200", d.basis, 200.0);
        e.dazu(1, GameMode.SURVIVAL);
        sekunden(ds, e, 10);
        pruefe("ein Spieler: 200", d.basis, 200.0);
        pruefe("ein Spieler: keine Meldung", e.chat, List.of());

        e.dazu(2, GameMode.SURVIVAL);
        sekunden(ds, e, 1);
        pruefe("drei Spieler: 400", d.basis, 400.0);
        pruefe("volle Gesundheit bleibt voll", d.leben, 400.0);
        e.dazu(1, GameMode.SURVIVAL);
        sekunden(ds, e, 3);
        pruefe("Meldung erst, wenn eine Weile niemand mehr dazukommt", e.chat, List.of());
        sekunden(ds, e, 10);
        pruefe("eine Meldung mit dem Endwert", e.chat, List.of("Der Drache wird stärker: 500 Lebenspunkte"));

        d.leben = 250;
        e.dazu(5, GameMode.SURVIVAL);
        sekunden(ds, e, 10);
        pruefe("neun Spieler: 1000", d.basis, 1000.0);
        pruefe("halbe Gesundheit bleibt halb", d.leben, 500.0);

        while (e.spieler.size() > 1) {
            e.spieler.remove(e.spieler.size() - 1);
        }
        d.leben = 300;
        sekunden(ds, e, 10);
        pruefe("gehen Spieler, sinkt nichts", d.basis, 1000.0);
        pruefe("und die Gesundheit bleibt", d.leben, 300.0);

        DrachenStaerke nachNeustart = neu(true);
        e.dazu(2, GameMode.SURVIVAL);
        sekunden(nachNeustart, e, 10);
        pruefe("nach Neustart: weniger Spieler als zuvor senken nichts (Wert steckt am Drachen)", d.basis, 1000.0);

        Drache wieder = new Drache();
        e.drachen.clear();
        e.drachen.add(wieder.d);
        e.dazu(1, GameMode.ADVENTURE);
        e.dazu(3, GameMode.SPECTATOR);
        sekunden(ds, e, 1);
        pruefe("wiederbelebter Drache: neu gezählt, Zuschauer zählen nicht", wieder.basis, 500.0);

        Ende gross = new Ende(World.Environment.THE_END);
        Drache g = new Drache();
        gross.drachen.add(g.d);
        gross.dazu(30, GameMode.SURVIVAL);
        sekunden(ds, gross, 1);
        pruefe("30 Spieler: 3100, keine Obergrenze im Plugin", g.basis, 3100.0);

        Drache knapp = new Drache();
        knapp.deckel = 1024;
        knapp.leben = 100;
        gross.drachen.clear();
        gross.drachen.add(knapp.d);
        sekunden(ds, gross, 3);
        pruefe("Deckel aus spigot.yml: anteilig auf das erreichbare Maximum", knapp.leben, 512.0);

        Drache sterbend = new Drache();
        sterbend.leben = 1;
        sterbend.phase = EnderDragon.Phase.DYING;
        gross.drachen.clear();
        gross.drachen.add(sterbend.d);
        sekunden(ds, gross, 2);
        pruefe("sterbender Drache bleibt unberührt", sterbend.basis + "/" + sterbend.leben, "200.0/1.0");

        Ende oben = new Ende(World.Environment.NORMAL);
        Drache fremd = new Drache();
        oben.drachen.add(fremd.d);
        oben.dazu(5, GameMode.SURVIVAL);
        sekunden(ds, oben, 2);
        pruefe("nur im End", fremd.basis, 200.0);

        Ende aus = new Ende(World.Environment.THE_END);
        Drache ad = new Drache();
        aus.drachen.add(ad.d);
        aus.dazu(5, GameMode.SURVIVAL);
        sekunden(neu(false), aus, 2);
        pruefe("ausgeschaltet: nichts", ad.basis, 200.0);

        if (fehler > 0) {
            throw new AssertionError(fehler + " Fehler");
        }
        System.out.println("DrachenStaerkeTest ok");
    }
}
