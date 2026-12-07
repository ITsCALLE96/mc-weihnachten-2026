package de.grahl.serverwahl;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Je Discord-Konto ein Java- UND ein Bedrock-Eintrag (Pascal 07.12.): eine neue Anmeldung ersetzt nur den Eintrag derselben Edition.
 * Dazu die Zusammenfassung der Clan-Mitglieder je Person. Aufruf: test/test.sh <paper-ordner>
 */
public final class ZweiKontenTest {

    private static int fehler;

    private static void pruefe(String fall, Object ist, Object soll) {
        boolean ok = java.util.Objects.equals(ist, soll);
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK     " : "FEHLER ") + fall + (ok ? "" : " → „" + ist + "“ (erwartet „" + soll + "“)"));
    }

    private static String namen(List<DiscordWhitelist.Eintrag> l) {
        return l.stream().map(e -> e.name + "/" + e.edition + e.gilden).collect(Collectors.joining(" "));
    }

    public static void main(String[] args) {
        UUID java1 = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID java2 = UUID.fromString("22222222-2222-2222-2222-222222222222");
        UUID bed1 = new UUID(0L, 42L);
        String ich = "100001";

        DiscordWhitelist.Datei d = new DiscordWhitelist.Datei();
        var r = DiscordWhitelist.setzen(d, ich, "Steve", java1, "java", "g1");
        pruefe("erste Anmeldung ist neu", r.neu(), true);
        pruefe("erste Anmeldung: kein anderes Konto", r.andere(), null);

        r = DiscordWhitelist.setzen(d, ich, ".Gamer", bed1, "bedrock", "g1");
        pruefe("Bedrock dazu: Java bleibt", namen(d.eintraege), "Steve/java[g1] .Gamer/bedrock[g1]");
        pruefe("Bedrock dazu: anderes Konto genannt", r.andere() == null ? null : r.andere().name, "Steve");
        pruefe("Bedrock dazu: neu", r.neu(), true);
        pruefe("Bedrock dazu: nichts ersetzt", r.ersetzt(), null);

        r = DiscordWhitelist.setzen(d, ich, "Alex", java2, "java", "g2");
        pruefe("Java-Wechsel ersetzt nur Java, Freigaben bleiben", namen(d.eintraege), "Alex/java[g1, g2] .Gamer/bedrock[g1]");
        pruefe("Java-Wechsel: ersetzter Name", r.ersetzt(), "Steve");
        pruefe("Java-Wechsel: Bedrock als anderes Konto", r.andere() == null ? null : r.andere().name, ".Gamer");
        pruefe("Java-Wechsel: nicht neu", r.neu(), false);

        DiscordWhitelist.Datei u = new DiscordWhitelist.Datei();
        DiscordWhitelist.setzen(u, "999999", "Fremd", UUID.randomUUID(), "java", "g1");
        DiscordWhitelist.setzen(u, ich, ".Gamer", bed1, "bedrock", "g1");
        DiscordWhitelist.setzen(u, ich, "Steve", java1, "java", "g1");
        pruefe("Java steht in der Datei vor Bedrock derselben Person (Website nimmt den ersten)",
                namen(u.eintraege), "Fremd/java[g1] Steve/java[g1] .Gamer/bedrock[g1]");
        pruefe("alle(): Java zuerst", namen(DiscordWhitelist.alle(u, ich)), "Steve/java[g1] .Gamer/bedrock[g1]");
        pruefe("alle(): unbekannte Person leer", DiscordWhitelist.alle(u, "123456").size(), 0);

        DiscordWhitelist.Datei alt = new DiscordWhitelist.Datei();
        DiscordWhitelist.Eintrag e = new DiscordWhitelist.Eintrag();
        e.discord = ich;
        e.name = "Alt";
        e.uuid = java1.toString();
        alt.eintraege.add(e);
        DiscordWhitelist.setzen(alt, ich, "Alex", java2, "java", "g1");
        pruefe("Eintrag ohne Edition gilt als Java (Name beginnt nicht mit .)", alt.eintraege.size(), 1);
        e.edition = null;
        e.name = ".AltBedrock";
        DiscordWhitelist.setzen(alt, ich, "Steve", java1, "java", "g1");
        pruefe("Eintrag ohne Edition mit . gilt als Bedrock", alt.eintraege.size(), 2);

        // Clans: je Person ein Mitglied, auch wenn beide Konten in der Gruppe sind
        UUID ohne = UUID.randomUUID();
        java.util.function.Function<UUID, String> discord = x -> x.equals(java1) || x.equals(bed1) ? ich : null;
        java.util.function.Function<String, List<UUID>> konten = x -> List.of(java1, bed1);
        pruefe("Bedrock zuerst in der Gruppe: Java vertritt die Person",
                Clans.personen(List.of(bed1, ohne, java1), discord, konten), List.of(java1, ohne));
        pruefe("nur Bedrock in der Gruppe: Bedrock vertritt", Clans.personen(List.of(bed1), discord, konten), List.of(bed1));

        if (fehler > 0) {
            throw new AssertionError(fehler + " Fehler");
        }
        System.out.println("ZweiKontenTest ok");
    }
}
