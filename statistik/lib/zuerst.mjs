// „Wer war zuerst?“: wer eine Sache seit der Eröffnung als Erster geschafft hat.
// Quelle sind die Zeitstempel in den Fortschrittsdateien (sekundengenau, deshalb auch rückwirkend). Für den Warden gibt es
// keinen Fortschritt, nur den Zähler: dort grenzen die nächtlichen Sicherungen den Tag ein. Andere reine Zähler haben kein
// Datum und stehen deshalb nicht in der Liste.
// Ausgeblendete tauchen wie überall nicht auf; der nächste Sichtbare rückt nach.
import { isoBerlin, berlinDatum } from './zeit.mjs';

const mob = (art) => ({ fortschritt: 'adventure/kill_all_mobs', kriterium: `minecraft:${art}` });
const erledigt = (kennung) => ({ fortschritt: kennung });

// Reihenfolge = Reihenfolge auf der Seite. text = jemand hat es, offen = noch zu haben.
export const ZUERST = [
  { id: 'drache', gruppe: 'kampf', titel: 'Enderdrache besiegt', ...erledigt('end/kill_dragon'),
    text: 'Hat der Flugechse das Licht ausgeknipst.', offen: 'Der Drache lebt noch und findet das ziemlich lustig.' },
  { id: 'wither', gruppe: 'kampf', titel: 'Wither erlegt', ...mob('wither'),
    text: 'Drei Köpfe, null Chance.', offen: 'Drei Köpfe warten auf den ersten Mutigen.' },
  { id: 'warden', gruppe: 'kampf', titel: 'Warden erlegt', zaehler: 'killed:warden',
    text: 'Hat den Blinden im Keller verhauen. Mutig oder lebensmüde.', offen: 'Bisher sind alle weggeschlichen. Feiglinge.' },
  { id: 'waechter', gruppe: 'kampf', titel: 'Großen Wächter erlegt', ...mob('elder_guardian'),
    text: 'Hat dem Riesenfisch den Laserpointer abgenommen.', offen: 'Der große Fisch glotzt weiter. Traut sich wer ins Wasser?' },
  { id: 'breeze', gruppe: 'kampf', titel: 'Breeze erlegt', ...mob('breeze'),
    text: 'Hat dem Wirbelwind die Luft rausgelassen.', offen: 'In den Prüfungskammern pustet noch jemand ungestraft.' },
  { id: 'verwuester', gruppe: 'kampf', titel: 'Verwüster erlegt', ...mob('ravager'),
    text: 'Hat den wütenden Ochsen vom Hof gejagt.', offen: 'Der Ochse mit der schlechten Laune sucht noch einen Gegner.' },
  { id: 'ghast', gruppe: 'kampf', titel: 'Ghast erlegt', ...mob('ghast'),
    text: 'Hat die Heulboje abgestellt.', offen: 'Im Nether heult es noch ununterbrochen.' },
  { id: 'shulker', gruppe: 'kampf', titel: 'Shulker erlegt', ...mob('shulker'),
    text: 'Hat die erste freche Kiste geknackt.', offen: 'Im End sitzen noch alle Kisten gemütlich auf ihrem Deckel.' },

  { id: 'diamant', gruppe: 'weg', titel: 'Erster Diamant', ...erledigt('story/mine_diamond'),
    text: 'Reich, bevor die anderen eine Spitzhacke hatten.', offen: 'Alle graben noch im Dreck.' },
  { id: 'verzauberung', gruppe: 'weg', titel: 'Erste Verzauberung', ...erledigt('story/enchant_item'),
    text: 'Hat zuerst am Zaubertisch Level verbraten.', offen: 'Der Zaubertisch wartet. Sehr geduldig.' },
  { id: 'pruefung', gruppe: 'weg', titel: 'Erste Prüfungskammer', ...erledigt('adventure/minecraft_trials_edition'),
    text: 'Ist als Erstes in den Gruselkeller spaziert.', offen: 'Noch hat niemand den Keller gefunden.' },
  { id: 'held', gruppe: 'weg', titel: 'Erster Held des Dorfes', ...erledigt('adventure/hero_of_the_village'),
    text: 'Von Dorfbewohnern bejubelt. Hmmm!', offen: 'Die Dörfer retten sich offenbar selbst.' },
  { id: 'nether', gruppe: 'weg', titel: 'Als Erstes im Nether', ...erledigt('story/enter_the_nether'),
    text: 'Konnte es nicht abwarten, gegrillt zu werden.', offen: 'Das Portal bleibt kalt.' },
  { id: 'netherite', gruppe: 'weg', titel: 'Erste volle Netheritrüstung', ...erledigt('nether/netherite_armor'),
    text: 'Von Kopf bis Fuß in Angeberblech.', offen: 'Alle laufen noch in Billigklamotten rum.' },
  { id: 'leuchtfeuer', gruppe: 'weg', titel: 'Erstes Leuchtfeuer', ...erledigt('nether/create_beacon'),
    text: 'Seitdem sieht man die Angeberei kilometerweit.', offen: 'Der Himmel ist noch ganz ohne Lichtshow.' },
  { id: 'totem', gruppe: 'weg', titel: 'Erstes Totem gezündet', ...erledigt('adventure/totem_of_undying'),
    text: 'War eigentlich schon tot. Zählt aber nicht.', offen: 'Noch hat niemand den Tod ausgetrickst.' },
  { id: 'end', gruppe: 'weg', titel: 'Als Erstes im End', ...erledigt('story/enter_the_end'),
    text: 'Ist zuerst ins Nichts gehüpft.', offen: 'Das End ist noch unberührt.' },
  { id: 'elytra', gruppe: 'weg', titel: 'Erste eigene Elytra', ...erledigt('end/elytra'),
    text: 'Läuft nicht mehr, fliegt nur noch.', offen: 'Alle gehen noch zu Fuß. Wie peinlich.' },
];

// „2026-11-29 17:18:16 +0100“
const fortschrittsZeit = (t) => Date.parse(String(t).replace(' ', 'T').replace(/ ([+-]\d\d)(\d\d)$/, '$1:$2'));

function zeitAus(json, d) {
  const a = json?.[`minecraft:${d.fortschritt}`];
  if (!a) return NaN;
  // Mob-Kill: das einzelne Kriterium, der Gesamtfortschritt braucht alle Monster
  if (d.kriterium) return fortschrittsZeit(a.criteria?.[d.kriterium]);
  if (a.done !== true) return NaN;
  return Math.max(...Object.values(a.criteria ?? {}).map(fortschrittsZeit));
}

function ausFortschritten(d, { fortschritte, start, sichtbar }) {
  let beste = Infinity;
  let uuids = [];
  for (const [uuid, json] of fortschritte) {
    if (!sichtbar(uuid)) continue;
    const zeit = zeitAus(json, d);
    if (!(zeit >= start) || zeit > beste) continue;
    if (zeit < beste) { beste = zeit; uuids = []; }
    uuids.push(uuid);
  }
  return uuids.length ? { uuids: uuids.sort(), zeit: isoBerlin(beste) } : null;
}

// sicherungen: [{ datum, statistiken }] aufsteigend; statistiken: aktueller Stand
function ausZaehler(d, { sicherungen, statistiken, start, jetzt, sichtbar }) {
  const eroeffnung = berlinDatum(start);
  const treffer = (karte) => [...karte].filter(([, w]) => w[d.zaehler] > 0).map(([u]) => u);
  // Die Sicherung vom Eröffnungstag (03:50) liegt noch davor: wer da schon zählte, war beim Aufbau-Test
  const vorher = new Set(sicherungen.filter((s) => s.datum <= eroeffnung).flatMap((s) => treffer(s.statistiken)));
  const neue = (karte) => treffer(karte).filter((u) => !vorher.has(u) && sichtbar(u)).sort();
  let von = eroeffnung;
  for (const s of sicherungen.filter((x) => x.datum > eroeffnung)) {
    const uuids = neue(s.statistiken);
    if (uuids.length) return { uuids, von, bis: s.datum };
    von = s.datum;
  }
  const uuids = neue(statistiken);
  return uuids.length ? { uuids, von, bis: berlinDatum(jetzt) } : null;
}

export function baueZuerst({ fortschritte, sicherungen = [], statistiken = new Map(), start, jetzt, sichtbar }) {
  const quellen = { fortschritte, sicherungen, statistiken, start, jetzt, sichtbar };
  return ZUERST.map((d) => {
    const fund = d.zaehler ? ausZaehler(d, quellen) : ausFortschritten(d, quellen);
    return { id: d.id, gruppe: d.gruppe, titel: d.titel, text: fund ? d.text : d.offen, uuids: [], ...fund };
  });
}
