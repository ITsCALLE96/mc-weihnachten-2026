#!/usr/bin/env python3
"""Kleiner RCON-Client für die SMP-Konsole (restic-Sicherung, 03.11.). Liest Port und Passwort aus server.properties der Instanz
(nur root/amp lesbar, das Passwort steht nirgends sonst). Aufruf: mc-rcon.py <server.properties> <befehl …>  → Antwort auf stdout.
Exit 2 = keine Verbindung (RCON aus oder Server aus), 3 = Passwort falsch."""
import socket
import struct
import sys


def lesen(p):
    werte = {}
    for z in open(p, encoding="utf-8", errors="replace"):
        if "=" in z and not z.startswith("#"):
            k, v = z.rstrip("\n").split("=", 1)
            werte[k.strip()] = v
    return werte


def paket(s, pid, typ, text):
    d = text.encode("utf-8") + b"\x00\x00"
    s.sendall(struct.pack("<iii", len(d) + 8, pid, typ) + d)


def antwort(s):
    kopf = b""
    while len(kopf) < 4:
        t = s.recv(4 - len(kopf))
        if not t:
            raise OSError("Verbindung zu")
        kopf += t
    n = struct.unpack("<i", kopf)[0]
    d = b""
    while len(d) < n:
        t = s.recv(n - len(d))
        if not t:
            raise OSError("Verbindung zu")
        d += t
    pid, typ = struct.unpack("<ii", d[:8])
    return pid, d[8:-2].decode("utf-8", "replace")


def main():
    w = lesen(sys.argv[1])
    if w.get("enable-rcon") != "true" or not w.get("rcon.password"):
        print("RCON ist aus", file=sys.stderr)
        sys.exit(2)
    try:
        s = socket.create_connection((w.get("server-ip") or "127.0.0.1", int(w.get("rcon.port", "25575"))), timeout=120)
    except OSError as e:
        print("keine Verbindung:", e, file=sys.stderr)
        sys.exit(2)
    with s:
        paket(s, 1, 3, w["rcon.password"])
        pid, _ = antwort(s)
        if pid == -1:
            print("RCON-Passwort falsch", file=sys.stderr)
            sys.exit(3)
        paket(s, 2, 2, " ".join(sys.argv[2:]))
        print(antwort(s)[1])


if __name__ == "__main__":
    main()
