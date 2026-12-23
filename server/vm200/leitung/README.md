# Leitungsmessung (VM200)

Zeigt bei Lag-Meldungen, ob die Internetleitung voll oder langsam war. `mc-last.py` misst nur den Server selbst.

- CSV: `/home/amp/mc-archiv/leitung/JJJJ-MM-TT.csv`, 30 Tage
- Down/Up: ganzes Heimnetz laut FRITZ!Box (UPnP, ohne Anmeldung); Leitung ca. 224/30 Mbit/s
- Leerer Ping = keine Antwort innerhalb 1 s

Einspielen: Skript nach `/usr/local/sbin/` (0755), Unit nach `/etc/systemd/system/`, Ordner anlegen (Besitzer `amp`), `systemctl enable --now mc-leitung`.

Entfernen: `systemctl disable --now mc-leitung`, beide Dateien löschen.
