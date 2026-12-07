package de.grahl.serverwahl;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import org.bukkit.Input;
import org.bukkit.Location;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.entity.Player;
import org.bukkit.event.player.PlayerInputEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.util.Vector;

/**
 * Spawn-Elytra für beide Editionen (Pascal 07.12.): Bedrock schwebt statt zu gleiten, der Schub geht auch per Springen.
 * Aufruf: test/test.sh <paper-ordner>
 */
public final class SpawnElytraTest {

    private static int fehler;

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = java.util.Objects.equals(ist, soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    private static Input eingabe(boolean springt) {
        return (Input) Proxy.newProxyInstance(Input.class.getClassLoader(), new Class<?>[] {Input.class},
                (s, m, a) -> m.getName().equals("isJump") ? springt : false);
    }

    private static final class Spieler {
        final UUID uuid = UUID.randomUUID();
        boolean gleitet;
        boolean online = true;
        boolean haelt;
        int schuebe;
        final List<String> hinweise = new ArrayList<>();
        final Player p;

        Spieler() {
            p = (Player) Proxy.newProxyInstance(Player.class.getClassLoader(), new Class<?>[] {Player.class}, (s, m, a) -> {
                switch (m.getName()) {
                    case "getUniqueId":
                        return uuid;
                    case "isGliding":
                        return gleitet;
                    case "setGliding":
                        gleitet = (Boolean) a[0];
                        return null;
                    case "isOnline":
                        return online;
                    case "getCurrentInput":
                        return eingabe(haelt);
                    case "getLocation":
                        return new Location(null, 0, 200, 0);
                    case "getVelocity":
                        return new Vector();
                    case "setVelocity":
                        schuebe++;
                        return null;
                    case "sendActionBar":
                        hinweise.add(net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer.plainText()
                                .serialize((net.kyori.adventure.text.Component) a[0]));
                        return null;
                    case "hashCode":
                        return uuid.hashCode();
                    case "equals":
                        return s == a[0];
                    default:
                        throw new UnsupportedOperationException(m.getName());
                }
            });
        }

        /** Meldet den Zustand der Sprungtaste so, wie der Server es tut: erst das Ereignis, danach gilt er als aktuell. */
        void taste(SpawnElytra se, boolean springt) {
            se.beimSpringen(new PlayerInputEvent(p, eingabe(springt)));
            haelt = springt;
        }
    }

    public static void main(String[] args) {
        Set<UUID> bedrock = new HashSet<>();
        Set<UUID> schwebt = new HashSet<>();
        List<String> effekte = new ArrayList<>();
        List<UUID> quest = new ArrayList<>();
        List<BooleanSupplier> laufend = new ArrayList<>();
        SpawnElytra.Schwebe schwebe = new SpawnElytra.Schwebe() {
            public boolean hat(Player p) {
                return schwebt.contains(p.getUniqueId());
            }

            public void geben(Player p) {
                schwebt.add(p.getUniqueId());
                effekte.add("geben");
            }

            public void nehmen(Player p) {
                schwebt.remove(p.getUniqueId());
                effekte.add("nehmen");
            }

            public void quest(Player p) {
                quest.add(p.getUniqueId());
            }
        };
        SpawnElytra se = new SpawnElytra(p -> bedrock.contains(p.getUniqueId()), schwebe, laufend::add);
        YamlConfiguration c = new YamlConfiguration();
        c.set("aktiv", true);
        c.set("schub-ticks", 3);
        se.laden(c);
        Runnable ticks = () -> {
            for (int i = 0; i < 10; i++) {
                laufend.removeIf(t -> !t.getAsBoolean());
            }
        };

        Spieler j = new Spieler();
        j.haelt = true;
        se.starten(j.p);
        pruefe("Java gleitet", j.gleitet, true);
        pruefe("Java bekommt keinen sanften Fall", effekte, List.of());
        pruefe("Hinweis Java", j.hinweise, List.of("Gleiten! [F] oder Springen für einen Schub"));
        j.taste(se, true);
        ticks.run();
        pruefe("gehaltene Sprungtaste schiebt nicht", j.schuebe, 0);
        j.taste(se, false);
        ticks.run();
        pruefe("Loslassen schiebt nicht", j.schuebe, 0);
        j.taste(se, true);
        ticks.run();
        pruefe("frisch gedrückt: Schub über schub-ticks", j.schuebe, 3);
        j.taste(se, false);
        j.taste(se, true);
        ticks.run();
        pruefe("nur ein Schub je Flug", j.schuebe, 3);
        se.beenden(j.p);
        pruefe("Landen beendet das Gleiten", j.gleitet, false);

        Spieler b = new Spieler();
        bedrock.add(b.uuid);
        se.starten(b.p);
        pruefe("Bedrock gleitet nicht", b.gleitet, false);
        pruefe("Bedrock bekommt sanften Fall", effekte, List.of("geben"));
        pruefe("Bedrock: Abflug-Quest zählt auch ohne Gleiten (Java zählt über das Gleiten)", quest, List.of(b.uuid));
        pruefe("Hinweis Bedrock", b.hinweise, List.of("Schweben! Springen für einen Schub"));
        b.taste(se, true);
        laufend.removeIf(t -> !t.getAsBoolean());
        pruefe("Bedrock: Schub ohne zu gleiten", b.schuebe, 1);
        se.beenden(b.p);
        ticks.run();
        pruefe("Landen stoppt den laufenden Schub", b.schuebe, 1);
        pruefe("Landen nimmt den sanften Fall", effekte, List.of("geben", "nehmen"));

        b.taste(se, false);
        b.taste(se, true);
        ticks.run();
        pruefe("ohne Flug kein Schub", b.schuebe, 1);

        b.taste(se, false);
        se.starten(b.p);
        b.taste(se, true);
        ticks.run();
        pruefe("nächster Flug: wieder ein Schub", b.schuebe, 4);
        effekte.clear();
        se.beimVerlassen(new PlayerQuitEvent(b.p, (net.kyori.adventure.text.Component) null, PlayerQuitEvent.QuitReason.DISCONNECTED));
        pruefe("Verlassen im Flug nimmt den Effekt", effekte, List.of("nehmen"));

        Spieler t = new Spieler();
        bedrock.add(t.uuid);
        schwebt.add(t.uuid);
        effekte.clear();
        se.starten(t.p);
        se.beenden(t.p);
        pruefe("eigener Trank wird weder ersetzt noch genommen", effekte, List.of());

        if (fehler > 0) {
            throw new AssertionError(fehler + " Fehler");
        }
        System.out.println("SpawnElytraTest ok");
    }
}
