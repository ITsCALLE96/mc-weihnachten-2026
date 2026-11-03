#!/usr/bin/env python3
"""Last-Messung VM200 (Pascal 03.11., Grundlage für die Kapazitätsentscheidung). Läuft jede Minute (mc-last.timer), als root.
Eine RCON-Verbindung zum SMP (127.0.0.1, Port/Passwort aus server.properties) mit `tps`, `mspt`, `list`, dazu aus /proc CPU-Last
(alle Kerne, Mittel seit der letzten Messung), RAM und Netz ens18 (Mbit/s, Mittel seit der letzten Messung).
Schreibt eine CSV-Zeile pro Minute nach /home/amp/mc-archiv/last/JJJJ-MM-TT.csv (Berliner Zeit, Systemzeitzone) und den Alarm-Stand nach
/srv/ampdata/mc-netzwerk-geteilt/status/last.json. Den Alarm schickt mc-healthcheck.py auf dem Proxmox-Host (Webhook liegt nur dort).
Server aus oder RCON weg → TPS/MSPT/Spieler leer, der Rest wird trotzdem geschrieben. Nur Standardbibliothek."""
import json
import os
import re
import socket
import struct
import time

SMP = "/home/amp/.ampdata/instances/MinecraftSMP01/Minecraft/server.properties"
ORDNER = "/home/amp/mc-archiv/last"
STATUS = "/srv/ampdata/mc-netzwerk-geteilt/status/last.json"
ZUSTAND = "/var/lib/mc-last/zustand.json"
NETZ = "ens18"
MSPT_GRENZE = 50.0      # ms, Mittel der letzten Minute
UP_GRENZE = 30.0        # Mbit/s
SPALTEN = ["zeit", "spieler", "tps_1m", "tps_5m", "mspt_1m", "mspt_1m_max", "mspt_5s", "cpu_prozent", "load1",
           "ram_belegt_mb", "ram_prozent", "up_mbit", "down_mbit"]
FARBE = re.compile("§.")


def rcon(befehle):
    w = {}
    for z in open(SMP, encoding="utf-8", errors="replace"):
        if "=" in z and not z.startswith("#"):
            k, v = z.rstrip("\n").split("=", 1)
            w[k.strip()] = v

    def senden(s, pid, typ, text):
        d = text.encode("utf-8") + b"\x00\x00"
        s.sendall(struct.pack("<iii", len(d) + 8, pid, typ) + d)

    def lesen(s):
        def genau(n):
            b = b""
            while len(b) < n:
                t = s.recv(n - len(b))
                if not t:
                    raise OSError("Verbindung zu")
                b += t
            return b
        n = struct.unpack("<i", genau(4))[0]
        d = genau(n)
        return struct.unpack("<i", d[:4])[0], d[8:-2].decode("utf-8", "replace")

    if w.get("enable-rcon") != "true":
        raise OSError("RCON aus")
    with socket.create_connection((w.get("server-ip") or "127.0.0.1", int(w.get("rcon.port", "25575"))), timeout=10) as s:
        senden(s, 1, 3, w["rcon.password"])
        if lesen(s)[0] == -1:
            raise OSError("RCON-Passwort falsch")
        aus = []
        for i, b in enumerate(befehle, 2):
            senden(s, i, 2, b)
            aus.append(FARBE.sub("", lesen(s)[1]))
        return aus


def spiel():
    """tps_1m, tps_5m, mspt_1m (Mittel), mspt_1m_max, mspt_5s (Mittel), spieler – leer bei Fehler"""
    leer = {k: "" for k in ("tps_1m", "tps_5m", "mspt_1m", "mspt_1m_max", "mspt_5s", "spieler")}
    try:
        tps, mspt, liste = rcon(["tps", "mspt", "list"])
    except (OSError, KeyError, ValueError, struct.error) as e:
        print("RCON:", e)
        return leer
    r = dict(leer)
    t = re.findall(r"\*?([\d.]+)", tps.split(":", 1)[-1])
    if len(t) >= 2:
        r["tps_1m"], r["tps_5m"] = t[0], t[1]
    # „avg/min/max“ für 5s, 10s, 1m
    m = re.findall(r"([\d.]+)/([\d.]+)/([\d.]+)", mspt)
    if len(m) >= 3:
        r["mspt_5s"], r["mspt_1m"], r["mspt_1m_max"] = m[0][0], m[2][0], m[2][2]
    s = re.search(r"There are (\d+)", liste)
    if s:
        r["spieler"] = s.group(1)
    return r


def proc():
    cpu = [int(x) for x in open("/proc/stat").readline().split()[1:]]
    leer_zeit = cpu[3] + cpu[4]
    mem = {z.split(":")[0]: int(z.split()[1]) for z in open("/proc/meminfo")}
    rx = tx = 0
    for z in open("/proc/net/dev"):
        if z.strip().startswith(NETZ + ":"):
            f = z.split(":", 1)[1].split()
            rx, tx = int(f[0]), int(f[8])
    return {"t": time.time(), "cpu_ges": sum(cpu), "cpu_leer": leer_zeit, "rx": rx, "tx": tx,
            "ram_mb": (mem["MemTotal"] - mem["MemAvailable"]) // 1024, "ram_ges": mem["MemTotal"] // 1024,
            "load1": open("/proc/loadavg").read().split()[0]}


def zahl(x):
    try:
        return float(x)
    except ValueError:
        return None


def main():
    os.makedirs(os.path.dirname(ZUSTAND), exist_ok=True)
    z = json.load(open(ZUSTAND)) if os.path.exists(ZUSTAND) else {}
    p = proc()
    r = spiel()
    vor = z.get("proc")
    cpu = up = down = ""
    if vor and 20 < p["t"] - vor["t"] < 600:
        dt = p["t"] - vor["t"]
        ges = p["cpu_ges"] - vor["cpu_ges"]
        if ges > 0:
            cpu = f"{100 * (1 - (p['cpu_leer'] - vor['cpu_leer']) / ges):.1f}"
        if p["tx"] >= vor["tx"] and p["rx"] >= vor["rx"]:
            up = f"{(p['tx'] - vor['tx']) * 8 / dt / 1e6:.2f}"
            down = f"{(p['rx'] - vor['rx']) * 8 / dt / 1e6:.2f}"
    z["proc"] = p
    zeile = {"zeit": time.strftime("%Y-%m-%d %H:%M"), "cpu_prozent": cpu, "load1": p["load1"], "ram_belegt_mb": str(p["ram_mb"]),
             "ram_prozent": f"{100 * p['ram_mb'] / p['ram_ges']:.1f}", "up_mbit": up, "down_mbit": down, **r}

    os.makedirs(ORDNER, exist_ok=True)
    datei = os.path.join(ORDNER, time.strftime("%Y-%m-%d") + ".csv")
    neu = not os.path.exists(datei)
    with open(datei, "a", encoding="utf-8") as f:
        if neu:
            f.write(",".join(SPALTEN) + "\n")
        f.write(",".join(str(zeile[k]) for k in SPALTEN) + "\n")
    for pfad in (ORDNER, datei):
        os.chown(pfad, 1001, 1001)

    # Alarm-Stand: Minuten am Stück über bzw. unter der Grenze. Fehlender Wert oder keine Spieler zählt nicht und setzt nicht zurück
    # (Leitung 03.11.: ohne Spieler stammen Upload/MSPT von NFS-Kopien, Chunky oder dem Start, das wären nachts Fehlalarme). Die CSV hat alles.
    mit_spielern = (zahl(r["spieler"]) or 0) > 0
    for name, wert, grenze in (("mspt", zahl(r["mspt_1m"]), MSPT_GRENZE), ("upload", zahl(up), UP_GRENZE)):
        a = z.setdefault(name, {"ueber": 0, "unter": 0})
        if wert is not None and mit_spielern:
            if wert > grenze:
                a["ueber"] += 1
                a["unter"] = 0
            else:
                a["unter"] += 1
                a["ueber"] = 0
        a["wert"] = wert
    status = {"zeit": int(time.time() * 1000), "spieler": r["spieler"], "mspt_grenze": MSPT_GRENZE, "upload_grenze": UP_GRENZE,
              "mspt": z["mspt"], "upload": z["upload"]}
    with open(STATUS + ".neu", "w") as f:
        json.dump(status, f)
    os.replace(STATUS + ".neu", STATUS)
    json.dump(z, open(ZUSTAND, "w"))
    print(",".join(str(zeile[k]) for k in SPALTEN))


if __name__ == "__main__":
    main()
