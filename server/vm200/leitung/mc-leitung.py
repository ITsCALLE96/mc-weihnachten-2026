#!/usr/bin/env python3
"""Leitungsmessung: alle 5 Sekunden Down-/Upload der FRITZ!Box (ganzes Heimnetz)
und Antwortzeit zum Router und ins Internet. Nur lesend, ohne Anmeldung.
Ausgabe: /home/amp/mc-archiv/leitung/JJJJ-MM-TT.csv (Berliner Zeit)."""
import glob, os, re, subprocess, time, urllib.request

ORDNER = "/home/amp/mc-archiv/leitung"
ROUTER = "192.168.178.1"
ZIEL = "1.1.1.1"
TAKT = 5
AUFHEBEN_TAGE = 30
DIENST = "urn:schemas-upnp-org:service:WANCommonInterfaceConfig:1"


def raten():
    """(down, up) in Mbit/s laut FRITZ!Box, sonst leer."""
    koerper = ('<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
               's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body>'
               f'<u:GetAddonInfos xmlns:u="{DIENST}"/></s:Body></s:Envelope>')
    anfrage = urllib.request.Request(
        f"http://{ROUTER}:49000/igdupnp/control/WANCommonIFC1", koerper.encode(),
        {"Content-Type": 'text/xml; charset="utf-8"', "SOAPAction": f"{DIENST}#GetAddonInfos"})
    try:
        text = urllib.request.urlopen(anfrage, timeout=2).read().decode()
        return tuple(
            f"{int(re.search(f'<New{n}>([0-9]+)<', text).group(1)) * 8 / 1e6:.2f}"
            for n in ("ByteReceiveRate", "ByteSendRate"))
    except Exception:
        return "", ""


def ping_start(ziel):
    return subprocess.Popen(["ping", "-n", "-c1", "-W1", ziel], stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, text=True, env={"LC_ALL": "C"})


def ping_ms(prozess):
    """Antwortzeit in ms, leer = keine Antwort innerhalb 1 s."""
    treffer = re.search(r"time=([0-9.]+) ms", prozess.communicate()[0])
    return treffer.group(1) if treffer else ""


def aufraeumen():
    grenze = time.time() - AUFHEBEN_TAGE * 86400
    for datei in glob.glob(os.path.join(ORDNER, "20??-??-??.csv")):
        if os.path.getmtime(datei) < grenze:
            os.remove(datei)


def main():
    tag = None
    while True:
        beginn = time.time()
        jetzt = time.localtime(beginn)
        heute = time.strftime("%Y-%m-%d", jetzt)
        if heute != tag:
            tag = heute
            aufraeumen()
        router, internet = ping_start(ROUTER), ping_start(ZIEL)
        down, up = raten()
        datei = os.path.join(ORDNER, heute + ".csv")
        neu = not os.path.exists(datei)
        with open(datei, "a", encoding="utf-8") as f:
            if neu:
                f.write("zeit,down_mbit,up_mbit,ping_router_ms,ping_internet_ms\n")
            f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S', jetzt)},{down},{up},"
                    f"{ping_ms(router)},{ping_ms(internet)}\n")
        time.sleep(max(0.0, TAKT - (time.time() - beginn)))


if __name__ == "__main__":
    main()
