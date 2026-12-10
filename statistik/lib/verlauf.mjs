// Verlauf für die Startseite: Tageswerte je Spieler seit der Eröffnung und Ereignisse am selben Zeitstrahl.
// Quelle sind die Nacht-Sicherungen (03:50): die Sicherung vom Tag D ist der Stand am Ende von D-1, heute zählt der
// aktuelle Stand. Fehlt eine Sicherung oder war jemand noch nicht dabei, steht dort null – nichts wird geschätzt.
// Datenschutz: nur sichtbare Spieler, nur Tage, nie Uhrzeiten.
import { WERT } from './titel.mjs';
import { berlinDatum, addiereTage } from './zeit.mjs';

// die großen Acht, Reihenfolge wie im Hub
export const WERTE = [
  { id: 'spielzeit', titel: 'Spielzeit', einheit: 'zeit' },
  { id: 'spenden', titel: 'Spenden', einheit: 'anzahl' },
  { id: 'abgebaut', titel: 'Abgebaute Blöcke', einheit: 'anzahl' },
  { id: 'mobs', titel: 'Erledigte Mobs', einheit: 'anzahl' },
  { id: 'strecke', titel: 'Strecke', einheit: 'strecke' },
  { id: 'tode', titel: 'Tode', einheit: 'anzahl' },
  { id: 'fortschritte', titel: 'Erfolge', einheit: 'anzahl' },
  { id: 'diamanten', titel: 'Diamanterze', einheit: 'anzahl' },
];

// „2026-11-29 17:18:16 +0100“
const fortschrittsZeit = (t) => Date.parse(String(t).replace(' ', 'T').replace(/ ([+-]\d\d)(\d\d)$/, '$1:$2'));

// Alle Tage von der Eröffnung bis heute, je mit dem Stand am Tagesende (Map uuid → Werte) oder null
function tagesStaende({ sicherungen, statistiken, start, jetzt }) {
  const nachDatum = new Map(sicherungen.map((s) => [s.datum, s.statistiken]));
  const heute = berlinDatum(jetzt);
  const aus = [];
  for (let tag = berlinDatum(start); tag <= heute; tag = addiereTage(tag, 1)) {
    aus.push({ tag, stand: tag === heute ? statistiken : nachDatum.get(addiereTage(tag, 1)) ?? null });
  }
  return aus;
}

function spenden(staende, sichtbare) {
  const aus = [];
  staende.forEach(({ tag, stand }, i) => {
    // am ersten Tag begann alles bei null; ohne Stand vom Vortag ist der Tag der Spende unbekannt
    const vortag = i ? staende[i - 1].stand : new Map();
    if (!stand || !vortag) return;
    for (const uuid of sichtbare) {
      const menge = (stand.get(uuid)?.['server:spenden'] ?? 0) - (vortag.get(uuid)?.['server:spenden'] ?? 0);
      if (menge > 0) aus.push({ tag, art: 'spende', uuids: [uuid], menge });
    }
  });
  return aus;
}

function erfolge({ fortschritte, start, sprache }, sichtbare) {
  const aus = [];
  for (const uuid of sichtbare) {
    const jeTag = new Map();
    const liste = Object.entries(fortschritte.get(uuid) ?? {})
      .filter(([id, a]) => id.startsWith('minecraft:') && !id.startsWith('minecraft:recipes/') && a?.done === true)
      .map(([id, a]) => ({ titel: sprache?.de?.[`advancements.${id.slice(10).replaceAll('/', '.')}.title`], zeit: Math.max(...Object.values(a.criteria ?? {}).map(fortschrittsZeit)) }))
      .filter((e) => e.titel && e.zeit >= start)
      .sort((a, b) => a.zeit - b.zeit);
    for (const { titel, zeit } of liste) {
      const tag = berlinDatum(zeit);
      if (!jeTag.has(tag)) jeTag.set(tag, []);
      jeTag.get(tag).push(titel);
    }
    for (const [tag, titel] of jeTag) aus.push({ tag, art: 'erfolg', uuids: [uuid], erfolge: titel });
  }
  return aus;
}

export function baueVerlauf(quellen) {
  const { sicherungen, statistiken, momente, sichtbar } = quellen;
  const staende = tagesStaende(quellen);
  const alle = new Set([...statistiken.keys(), ...sicherungen.flatMap((s) => [...s.statistiken.keys()])]);
  const sichtbare = [...alle].filter(sichtbar).sort();
  const spieler = {};
  for (const uuid of sichtbare) {
    const reihen = Object.fromEntries(WERTE.map(({ id }) => [id, staende.map(({ stand }) => (stand?.has(uuid) ? WERT[id](stand.get(uuid)) : null))]));
    if (staende.some(({ stand }) => stand?.has(uuid))) spieler[uuid] = reihen;
  }
  const erste = momente
    .filter((m) => m.uuids.every(sichtbar))
    .map((m) => ({ tag: m.zeit ? berlinDatum(Date.parse(m.zeit)) : m.bis, art: 'erster', uuids: m.uuids, satz: m.satz }));
  const ereignisse = [...erste, ...erfolge(quellen, Object.keys(spieler)), ...spenden(staende, Object.keys(spieler))]
    .sort((a, b) => a.tag.localeCompare(b.tag));
  return { tage: staende.map((s) => s.tag), werte: WERTE, spieler, ereignisse };
}
