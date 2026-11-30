package de.grahl.serverwahl;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

import org.bukkit.configuration.InvalidConfigurationException;
import org.bukkit.configuration.file.YamlConfiguration;

/**
 * Homes und Abklingzeiten in {@code plugins/Serverwahl/homes.yml}: je Spieler ein Home und je Befehl der letzte Zeitpunkt.
 * Ist die Datei unlesbar, wird nichts überschrieben, damit keine Homes verloren gehen.
 */
final class TeleportSpeicher {

    record Ort(String welt, double x, double y, double z, float yaw, float pitch) {
    }

    private final File datei;
    private final YamlConfiguration daten = new YamlConfiguration();
    private boolean defekt;

    TeleportSpeicher(File datei) {
        this.datei = datei;
        if (datei.exists()) {
            try {
                daten.load(datei);
            } catch (IOException | InvalidConfigurationException e) {
                defekt = true;
            }
        }
    }

    boolean defekt() {
        return defekt;
    }

    Ort home(UUID spieler) {
        String p = "spieler." + spieler + ".home.";
        String welt = daten.getString(p + "welt");
        if (welt == null) {
            return null;
        }
        return new Ort(welt, daten.getDouble(p + "x"), daten.getDouble(p + "y"), daten.getDouble(p + "z"),
                (float) daten.getDouble(p + "yaw"), (float) daten.getDouble(p + "pitch"));
    }

    /** false = nicht gespeichert (Datei defekt oder nicht schreibbar) */
    boolean homeSetzen(UUID spieler, Ort ort) {
        String p = "spieler." + spieler + ".home.";
        daten.set(p + "welt", ort.welt());
        daten.set(p + "x", ort.x());
        daten.set(p + "y", ort.y());
        daten.set(p + "z", ort.z());
        daten.set(p + "yaw", (double) ort.yaw());
        daten.set(p + "pitch", (double) ort.pitch());
        return speichern();
    }

    Long zuletzt(UUID spieler, String befehl) {
        String p = "spieler." + spieler + ".zuletzt." + befehl;
        return daten.contains(p) ? daten.getLong(p) : null;
    }

    void benutzt(UUID spieler, String befehl, long zeit) {
        daten.set("spieler." + spieler + ".zuletzt." + befehl, zeit);
        speichern();
    }

    private boolean speichern() {
        if (defekt) {
            return false;
        }
        try {
            File ordner = datei.getAbsoluteFile().getParentFile();
            Files.createDirectories(ordner.toPath());
            File neu = new File(ordner, datei.getName() + ".neu");
            daten.save(neu);
            Files.move(neu.toPath(), datei.toPath(), StandardCopyOption.REPLACE_EXISTING);
            return true;
        } catch (IOException e) {
            return false;
        }
    }
}
