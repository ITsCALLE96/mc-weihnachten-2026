package de.grahl.serverwahl;

import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Collectors;

import net.luckperms.api.LuckPerms;
import net.luckperms.api.model.user.User;
import net.luckperms.api.node.NodeType;
import net.luckperms.api.node.types.InheritanceNode;

import org.bukkit.Bukkit;

/** Gleicher Clan? Eigene Klasse, weil sie LuckPerms-Klassen lädt: nur aufrufen, wenn LuckPerms da ist. */
final class BaumClans {

    private BaumClans() {
    }

    /** ruft ergebnis auf, womöglich aus einem anderen Thread: der Besitzer kann offline sein und wird erst geladen */
    static void gleich(UUID spieler, UUID besitzer, Consumer<Boolean> ergebnis) {
        var anbieter = Bukkit.getServicesManager().getRegistration(LuckPerms.class);
        User ich = anbieter == null ? null : anbieter.getProvider().getUserManager().getUser(spieler);
        Set<String> meine = ich == null ? Set.of() : clans(ich);
        if (meine.isEmpty()) {
            ergebnis.accept(false);
            return;
        }
        LuckPerms lp = anbieter.getProvider();
        lp.getUserManager().loadUser(besitzer).whenComplete((u, fehler) -> ergebnis.accept(u != null && clans(u).stream().anyMatch(meine::contains)));
    }

    private static Set<String> clans(User u) {
        return u.getNodes(NodeType.INHERITANCE).stream().map(InheritanceNode::getGroupName)
                .filter(g -> g.startsWith("clan-")).collect(Collectors.toSet());
    }
}
