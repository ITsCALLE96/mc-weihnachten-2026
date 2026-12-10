package de.grahl.serverwahl;

import java.util.List;

/**
 * Test für Clans (Pascal 01.11., server/clans-api.md): Format von Kürzel, Name und Farbe, Sperrliste und Wortliste, Präfix und Gruppenname.
 * Die LuckPerms-Teile prüft der Testnetz-Durchlauf mit curl. Aufruf: test/test.sh <paper-ordner>   (nach build.sh)
 */
public final class ClansTest {

    private static int fehler;

    private static void pruefe(String fall, boolean ok) {
        if (!ok) {
            fehler++;
        }
        System.out.println((ok ? "OK    " : "FEHLER") + " " + fall);
    }

    public static void main(String[] args) {
        pruefe("gültig", Clans.formatFehler("NORD", "Die Nordmänner", "dark_aqua") == null);
        pruefe("Kürzel 10 Zeichen", Clans.formatFehler("ABCDEFGH12", "Name", "red") == null);
        pruefe("Kürzel 11 Zeichen", "kuerzel".equals(Clans.formatFehler("ABCDEFGH123", "Name", "red")));
        pruefe("Kürzel 1 Zeichen", "kuerzel".equals(Clans.formatFehler("A", "Name", "red")));
        pruefe("Kürzel klein (vorher groß machen)", "kuerzel".equals(Clans.formatFehler("nord", "Name", "red")));
        pruefe("Kürzel Sonderzeichen", "kuerzel".equals(Clans.formatFehler("NO-RD", "Name", "red")));
        pruefe("Kürzel Umlaut", "kuerzel".equals(Clans.formatFehler("NÖRD", "Name", "red")));
        pruefe("Name zu kurz", "name".equals(Clans.formatFehler("NORD", "ab", "red")));
        pruefe("Name mit Formatcode", "name".equals(Clans.formatFehler("NORD", "&cRot", "red")));
        pruefe("Name mit MiniMessage", "name".equals(Clans.formatFehler("NORD", "<red>Rot", "red")));
        pruefe("Name doppelte Leerzeichen", "name".equals(Clans.formatFehler("NORD", "Die  Nord", "red")));
        pruefe("Farbe schwarz", "farbe".equals(Clans.formatFehler("NORD", "Name", "black")));
        pruefe("Farbe unbekannt", "farbe".equals(Clans.formatFehler("NORD", "Name", "pink")));
        pruefe("14 Farben", Clans.FARBEN.size() == 14);
        List<String> sperr = List.of(Namen.grundform("ADMIN"), Namen.grundform("MOD"), Namen.grundform("SERVER"), Namen.grundform("OP"));
        List<String> beleid = List.of(Namen.grundform("depp"));
        pruefe("ADMIN gesperrt", "sperrliste".equals(Clans.sperrGrund("ADMIN", sperr, beleid)));
        pruefe("XADMINX gesperrt (lang, Teil)", "sperrliste".equals(Clans.sperrGrund("XADMINX", sperr, beleid)));
        pruefe("4DM1N gesperrt (Ersatzzeichen)", "sperrliste".equals(Clans.sperrGrund("4DM1N", sperr, beleid)));
        pruefe("MOD gesperrt", "sperrliste".equals(Clans.sperrGrund("MOD", sperr, beleid)));
        pruefe("MODERN erlaubt (kurzes Wort nur ganz)", Clans.sperrGrund("MODERN", sperr, beleid) == null);
        pruefe("Name „Die Mod Crew“ gesperrt (Wort)", "sperrliste".equals(Clans.sperrGrund("Die Mod Crew", sperr, beleid)));
        pruefe("TOPGANG erlaubt (OP nur als Wort)", Clans.sperrGrund("TOPGANG", sperr, beleid) == null);
        pruefe("Beleidigung als Teil", "beleidigung".equals(Clans.sperrGrund("D3PPEN", sperr, beleid)));
        pruefe("normal erlaubt", Clans.sperrGrund("NORD", sperr, beleid) == null);
        // Leitung 01.11.: Sperrliste nur fürs Kürzel; Name nur Wortliste + Amt als ganzes Wort; Name normieren
        pruefe("Name „Team Nord“ erlaubt", Clans.nameGrund("Team Nord", beleid) == null);
        pruefe("Name „Die Crew“ erlaubt", Clans.nameGrund("Die Crew", beleid) == null);
        pruefe("Name „Admin Gruppe“ gesperrt", "sperrliste".equals(Clans.nameGrund("Admin Gruppe", beleid)));
        pruefe("Name „Die Console“ gesperrt (l→i)", "sperrliste".equals(Clans.nameGrund("Die Console", beleid)));
        pruefe("Name „Moderne Bauer“ erlaubt (Amt nur ganz)", Clans.nameGrund("Moderne Bauer", beleid) == null);
        pruefe("Name mit Beleidigung", "beleidigung".equals(Clans.nameGrund("Die Deppen", beleid)));
        pruefe("Kürzel TEAM gesperrt", "sperrliste".equals(Clans.sperrGrund("TEAM", List.of(Namen.grundform("TEAM")), beleid)));
        pruefe("Name normieren", "Team Nord".equals(Clans.nameNormieren("  Team   Nord  ")));
        pruefe("normierter Name gültig", Clans.formatFehler("NORD", Clans.nameNormieren(" Team  Nord "), "red") == null);
        // Namen 01.11.: „&c[ADMIN]“ färbte den Namen mit → Tag und Name als Geschwister, Name weiß
        net.kyori.adventure.text.Component v = Namen.voll(Namen.tagAus("&c[ADMIN]"), "ITsCALLE96");
        net.kyori.adventure.text.Component nameTeil = v.children().get(1);
        pruefe("Name ist eigenes Kind und weiß", nameTeil instanceof net.kyori.adventure.text.TextComponent t && t.content().equals("ITsCALLE96")
                && net.kyori.adventure.text.format.NamedTextColor.WHITE.equals(t.color()));
        pruefe("Tag-Teil enthält [ADMIN] rot", net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer.plainText().serialize(v.children().get(0)).equals("[ADMIN] ")
                && net.kyori.adventure.text.serializer.legacy.LegacyComponentSerializer.legacySection().serialize(v.children().get(0)).startsWith("§c[ADMIN]"));
        pruefe("ohne Präfix nur der Name", net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer.plainText().serialize(Namen.voll(Namen.tagAus(null), "Steve")).equals("Steve"));
        pruefe("Clan-Präfix &3[NORD]: Name trotzdem weiß", Namen.voll(Namen.tagAus(Clans.praefix("NORD", "dark_aqua")), "x").children().get(1).color() == net.kyori.adventure.text.format.NamedTextColor.WHITE);
        net.kyori.adventure.text.Component st = Namen.voll(Namen.tagAus("&c[ADMIN]&r&r &5[TEST]"), "ITsCALLE96");
        pruefe("gestapelter Präfix: [ADMIN] [TEST] Name", net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer.plainText().serialize(st).equals("[ADMIN] [TEST] ITsCALLE96"));
        pruefe("gestapelter Präfix: Name weiß", st.children().get(1).color() == net.kyori.adventure.text.format.NamedTextColor.WHITE);
        pruefe("gestapelter Präfix: TEST lila", net.kyori.adventure.text.serializer.legacy.LegacyComponentSerializer.legacySection().serialize(st.children().get(0)).contains("§5[TEST]"));
        pruefe("Gruppe", Clans.gruppe("NORD").equals("clan-nord"));
        pruefe("Präfix", Clans.praefix("NORD", "dark_aqua").equals("&3[NORD]"));
        // Team-System 2.0 (09.12.): Rollen
        pruefe("Leiter darf verwalten", Clans.darfVerwalten(Clans.LEITER));
        pruefe("Mod darf verwalten", Clans.darfVerwalten(Clans.MOD));
        pruefe("Mitglied darf nicht verwalten", !Clans.darfVerwalten(Clans.MITGLIED));
        pruefe("Nicht-Mitglied (null) darf nicht verwalten", !Clans.darfVerwalten(null));
        pruefe("Leiter wirft Mod raus", Clans.darfRauswerfen(Clans.LEITER, Clans.MOD));
        pruefe("Leiter wirft Mitglied raus", Clans.darfRauswerfen(Clans.LEITER, Clans.MITGLIED));
        pruefe("Leiter wirft sich nicht raus", !Clans.darfRauswerfen(Clans.LEITER, Clans.LEITER));
        pruefe("Mod wirft Mitglied raus", Clans.darfRauswerfen(Clans.MOD, Clans.MITGLIED));
        pruefe("Mod wirft Mod nicht raus", !Clans.darfRauswerfen(Clans.MOD, Clans.MOD));
        pruefe("Mod wirft Leiter nicht raus", !Clans.darfRauswerfen(Clans.MOD, Clans.LEITER));
        pruefe("Mitglied wirft niemanden raus", !Clans.darfRauswerfen(Clans.MITGLIED, Clans.MITGLIED));
        pruefe("Fremder wirft niemanden raus", !Clans.darfRauswerfen(null, Clans.MITGLIED));
        java.util.UUID a = new java.util.UUID(0, 1);
        java.util.UUID b = new java.util.UUID(0, 2);
        java.util.UUID c = new java.util.UUID(0, 3);
        pruefe("Nachfolger: dienstältester Mod vor dem dienstältesten Mitglied", c.equals(Clans.nachfolger(List.of(a, b, c), java.util.Set.of(c))));
        pruefe("Nachfolger: mehrere Mods → der dienstälteste", b.equals(Clans.nachfolger(List.of(a, b, c), java.util.Set.of(b, c))));
        pruefe("Nachfolger: ohne Mod das dienstälteste Mitglied", a.equals(Clans.nachfolger(List.of(a, b, c), java.util.Set.of())));
        pruefe("Nachfolger: niemand übrig", Clans.nachfolger(List.of(), java.util.Set.of(a)) == null);
        pruefe("Nachfolger: Mod aus anderem Clan zählt nicht", a.equals(Clans.nachfolger(List.of(a, b), java.util.Set.of(c))));
        pruefe("Name ändern: gültig", Clans.formatFehler("NORD", Clans.nameNormieren(" Neue  Nordmänner "), "gold") == null);
        pruefe("Name ändern: Formatcode abgelehnt", "name".equals(Clans.formatFehler("NORD", "&4Rot", "gold")));
        pruefe("Farbe ändern: schwarz abgelehnt", "farbe".equals(Clans.formatFehler("NORD", "Name", "black")));
        pruefe("Präfix nach Kürzel-Umzug", Clans.praefix("SUED", "gold").equals("&6[SUED]") && Clans.gruppe("SUED").equals("clan-sued"));
        // Jede Farbe nur einmal (10.12.): Rot gehört den Admins
        java.util.Map<String, String> farben = new java.util.LinkedHashMap<>();
        farben.put("NORD", "gold");
        farben.put("SUED", "gold");
        farben.put("OST", "red");
        pruefe("freie Farbe hat keinen Besitzer", Clans.farbBesitzer("blue", farben, null) == null);
        pruefe("vergebene Farbe nennt das Team", "NORD".equals(Clans.farbBesitzer("gold", farben, null)));
        pruefe("eigenes Team zählt nicht", "SUED".equals(Clans.farbBesitzer("gold", farben, "NORD")));
        pruefe("nur das eigene Team hat die Farbe", Clans.farbBesitzer("gold", java.util.Map.of("NORD", "gold"), "NORD") == null);
        pruefe("Rot gehört dem Admin, auch ohne Teams", "admin".equals(Clans.farbBesitzer("red", java.util.Map.of(), null)));
        pruefe("Rot bleibt Admin, auch für das Team, das es schon hat", "admin".equals(Clans.farbBesitzer("red", farben, "OST")));
        pruefe("Dunkelrot ist nicht reserviert", Clans.farbBesitzer("dark_red", farben, null) == null);
        System.out.println(fehler == 0 ? "Clans: alles OK" : "Clans: " + fehler + " Fehler");
        if (fehler > 0) {
            System.exit(1);
        }
    }
}
