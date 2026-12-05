package de.grahl.serverwahl;

import com.sk89q.worldedit.bukkit.BukkitAdapter;
import com.sk89q.worldguard.LocalPlayer;
import com.sk89q.worldguard.WorldGuard;
import com.sk89q.worldguard.bukkit.WorldGuardPlugin;

import org.bukkit.block.Block;
import org.bukkit.entity.Player;

/** Bäume nur dort, wo die Person auch bauen darf. Eigene Klasse, weil sie WorldGuard-Klassen lädt: nur aufrufen, wenn WorldGuard da ist. */
final class BaumSchutz {

    private BaumSchutz() {
    }

    static boolean darfBauen(Player p, Block mitte) {
        LocalPlayer wer = WorldGuardPlugin.inst().wrapPlayer(p);
        var plattform = WorldGuard.getInstance().getPlatform();
        if (plattform.getSessionManager().hasBypass(wer, BukkitAdapter.adapt(mitte.getWorld()))) {
            return true;
        }
        var abfrage = plattform.getRegionContainer().createQuery();
        for (int dx = -1; dx <= 1; dx++) {
            for (int dz = -1; dz <= 1; dz++) {
                if (!abfrage.testBuild(BukkitAdapter.adapt(mitte.getRelative(dx, 0, dz).getLocation()), wer)) {
                    return false;
                }
            }
        }
        return true;
    }
}
