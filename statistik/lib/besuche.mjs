// Besucherzählung der Website, nur für die Verwaltung. Gespeichert wird je Berliner Tag und Person:
// Anmeldungen (m), Seitenaufrufe (a), zuletzt da (z). Keine IPs, keine Discord-IDs, keine Browserdaten.
// Eine Person ist nur über ihre UUID erkennbar, und nur solange sie in der Statistik sichtbar ist
// (namen = sichtbare Spieler aus dem Paket). Alle anderen landen im Sammeleintrag ohne Namen.
import { berlinDatum, ausBerlin } from './zeit.mjs';

export const TAGE = 90;
export const OHNE_NAME = '-';

// ältester Tag, der noch bleibt (heute und 89 davor)
function grenze(jetzt) {
  const mittag = ausBerlin(berlinDatum(jetzt), 12);
  return berlinDatum(mittag - (TAGE - 1) * 24 * 3600 * 1000);
}

const leer = () => ({ m: 0, a: 0, z: 0 });
const addiere = (ziel, von) => { ziel.m += von.m; ziel.a += von.a; ziel.z = Math.max(ziel.z, von.z); return ziel; };

export function zaehle(stand, { uuid, art, jetzt, namen }) {
  const tag = (stand.tage[berlinDatum(jetzt)] ??= {});
  const e = (tag[uuid && namen.has(uuid) ? uuid : OHNE_NAME] ??= leer());
  addiere(e, { m: art === 'anmeldung' ? 1 : 0, a: art === 'aufruf' ? 1 : 0, z: jetzt });
}

// Alte Tage löschen; wer inzwischen ausgeblendet ist, verliert auch rückwirkend die Kennung.
export function raeume(stand, jetzt, namen) {
  const ab = grenze(jetzt);
  for (const [datum, tag] of Object.entries(stand.tage)) {
    if (datum < ab) { delete stand.tage[datum]; continue; }
    if (!namen.size) continue; // ohne Spielerliste (Season-Wechsel) nichts zusammenwerfen
    for (const key of Object.keys(tag)) {
      if (key === OHNE_NAME || namen.has(key)) continue;
      addiere((tag[OHNE_NAME] ??= leer()), tag[key]);
      delete tag[key];
    }
  }
}

export function bericht(stand, jetzt, namen) {
  const ab = grenze(jetzt);
  const personen = new Map();
  let ohne = null;
  const tage = Object.keys(stand.tage).filter((d) => d >= ab).sort().reverse().map((datum) => {
    const t = { datum, anmeldungen: 0, aufrufe: 0, personen: 0, ohneName: false };
    for (const [key, e] of Object.entries(stand.tage[datum])) {
      t.anmeldungen += e.m;
      t.aufrufe += e.a;
      const name = namen.get(key);
      if (name === undefined) { t.ohneName = true; addiere((ohne ??= leer()), e); } else {
        t.personen += 1;
        addiere(personen.get(name) ?? personen.set(name, leer()).get(name), e);
      }
    }
    return t;
  });
  const zeile = (e) => ({ anmeldungen: e.m, aufrufe: e.a, zuletzt: new Date(e.z).toISOString() });
  return {
    tage,
    personen: [...personen].sort((a, b) => b[1].z - a[1].z).map(([name, e]) => ({ name, ...zeile(e) })),
    ohneName: ohne && zeile(ohne),
  };
}
