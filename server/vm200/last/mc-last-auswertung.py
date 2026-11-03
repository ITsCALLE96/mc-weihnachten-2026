#!/usr/bin/env python3
"""Abend-Spitzen aus der Last-Messung (mc-last.py). Aufruf auf VM200:
  mc-last-auswertung.py                 gestern und heute
  mc-last-auswertung.py 2026-11-06 …    bestimmte Tage
  mc-last-auswertung.py --tage 7        die letzten 7 Tage
  --von 16:00 --bis 24:00               Zeitfenster „Abend“ (Standard 16:00–24:00), --ganz = ganzer Tag
Je Tag: Minuten gemessen/mit Spielern, max. Spieler, TPS min, MSPT p95/max (Minuten-Mittel) und Spitzen-Tick, Upload/Download p95/max,
CPU p95/max, RAM max. Werte nur aus Minuten mit Messwert; p95 = 95 % der Minuten lagen darunter."""
import csv
import datetime as dt
import os
import sys

ORDNER = "/home/amp/mc-archiv/last"


def p95(w):
    if not w:
        return None
    w = sorted(w)
    return w[min(len(w) - 1, int(round(0.95 * (len(w) - 1))))]


def f(x, nach=1):
    return "–" if x is None else f"{x:.{nach}f}"


def zahlen(zeilen, k):
    out = []
    for z in zeilen:
        try:
            out.append(float(z[k]))
        except (ValueError, KeyError, TypeError):
            pass
    return out


def main():
    a = sys.argv[1:]
    von, bis, tage = "16:00", "24:00", []
    i = 0
    while i < len(a):
        if a[i] == "--von":
            von = a[i + 1]; i += 2
        elif a[i] == "--bis":
            bis = a[i + 1]; i += 2
        elif a[i] == "--ganz":
            von, bis = "00:00", "24:00"; i += 1
        elif a[i] == "--tage":
            heute = dt.date.today()
            tage += [str(heute - dt.timedelta(days=n)) for n in range(int(a[i + 1]) - 1, -1, -1)]; i += 2
        else:
            tage.append(a[i]); i += 1
    if not tage:
        heute = dt.date.today()
        tage = [str(heute - dt.timedelta(days=1)), str(heute)]
    print(f"Zeitfenster {von}–{bis}")
    print(f"{'Tag':<10} {'Min':>4} {'m.Sp':>4} {'Sp':>3} {'TPSmin':>6} {'MSPT95':>6} {'MSPTmx':>6} {'Tickmx':>6} "
          f"{'Up95':>5} {'Upmx':>5} {'Dn95':>5} {'Dnmx':>5} {'CPU95':>5} {'CPUmx':>5} {'RAMmx':>6}")
    for tag in tage:
        p = os.path.join(ORDNER, tag + ".csv")
        if not os.path.exists(p):
            print(f"{tag:<10} keine Daten")
            continue
        zeilen = [z for z in csv.DictReader(open(p, encoding="utf-8")) if von <= z["zeit"][11:16] < bis]
        sp = zahlen(zeilen, "spieler")
        mspt, up, dn, cpu = (zahlen(zeilen, k) for k in ("mspt_1m", "up_mbit", "down_mbit", "cpu_prozent"))
        tick, tps, ram = zahlen(zeilen, "mspt_1m_max"), zahlen(zeilen, "tps_1m"), zahlen(zeilen, "ram_prozent")
        mx = lambda w: max(w) if w else None
        print(f"{tag:<10} {len(zeilen):>4} {sum(1 for x in sp if x > 0):>4} {f(mx(sp), 0):>3} {f(min(tps) if tps else None):>6} "
              f"{f(p95(mspt)):>6} {f(mx(mspt)):>6} {f(mx(tick)):>6} {f(p95(up)):>5} {f(mx(up)):>5} {f(p95(dn)):>5} {f(mx(dn)):>5} "
              f"{f(p95(cpu), 0):>5} {f(mx(cpu), 0):>5} {f(mx(ram), 0) + '%':>6}")
    print("MSPT = Mittel je Minute (ms), Tickmx = längster Einzeltick, Up/Dn in Mbit/s (ens18, Minuten-Mittel), CPU % aller 10 Kerne")


if __name__ == "__main__":
    main()
