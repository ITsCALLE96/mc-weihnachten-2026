// „Große Momente“: was auf dem Server seit der Eröffnung zum ersten Mal passiert ist, als Chronik zum Nachlesen.
// Bewusst keine Rangliste, keine Zählung je Spieler und nichts Offenes: das soll kein Wettrennen werden.
// Quelle sind die Zeitstempel in den Fortschrittsdateien (sekundengenau, deshalb auch rückwirkend). Für den Warden gibt es
// keinen Fortschritt, nur den Zähler: dort grenzen die nächtlichen Sicherungen den Tag ein. Andere reine Zähler haben kein
// Datum und stehen deshalb nicht in der Liste.
// Ausgeblendete tauchen wie überall nicht auf; der nächste Sichtbare rückt nach.
import { isoBerlin, berlinDatum } from './zeit.mjs';

const mob = (art) => ({ fortschritt: 'adventure/kill_all_mobs', kriterium: `minecraft:${art}` });
const erledigt = (kennung) => ({ fortschritt: kennung });

// satz: {wer} setzt die Seite ein, {a|b} = Einzahl|Mehrzahl (mehrere in derselben Sekunde)
export const ZUERST = [
  { id: 'drache', ...erledigt('end/kill_dragon'),
    satz: '{wer} {hat|haben} als Erstes den Enderdrachen besiegt. Die Flugechse hatte sich das anders vorgestellt.' },
  { id: 'wither', ...mob('wither'),
    satz: '{wer} {hat|haben} als Erstes den Wither besiegt. Drei Köpfe, null Chance.' },
  { id: 'warden', zaehler: 'killed:warden',
    satz: '{wer} {hat|haben} als Erstes einen Warden verhauen. Mutig oder lebensmüde, man weiß es nicht.' },
  { id: 'waechter', ...mob('elder_guardian'),
    satz: '{wer} {hat|haben} als Erstes dem Großen Wächter den Laserpointer abgenommen.' },
  { id: 'breeze', ...mob('breeze'),
    satz: '{wer} {hat|haben} als Erstes einem Breeze die Luft rausgelassen.' },
  { id: 'verwuester', ...mob('ravager'),
    satz: '{wer} {hat|haben} als Erstes einen Verwüster erlegt. Der Ochse mit der schlechten Laune ist Geschichte.' },
  { id: 'ghast', ...mob('ghast'),
    satz: '{wer} {hat|haben} als Erstes eine Heulboje abgestellt, auch Ghast genannt.' },
  { id: 'shulker', ...mob('shulker'),
    satz: '{wer} {hat|haben} als Erstes einen Shulker geknackt. Der Deckel war wohl nicht dicht.' },
  { id: 'diamant', ...erledigt('story/mine_diamond'),
    satz: '{wer} {hat|haben} als Erstes Diamanten ausgebuddelt. Ab da wurde angegeben.' },
  { id: 'verzauberung', ...erledigt('story/enchant_item'),
    satz: '{wer} {hat|haben} als Erstes am Zaubertisch Level verbraten. Seitdem glitzert es hier.' },
  { id: 'pruefung', ...erledigt('adventure/minecraft_trials_edition'),
    satz: '{wer} {ist|sind} als Erstes in eine Prüfungskammer spaziert. Freiwillig. In so einen Gruselkeller.' },
  { id: 'held', ...erledigt('adventure/hero_of_the_village'),
    satz: '{wer} {hat|haben} als Erstes ein Dorf gerettet. Die Dorfbewohner sagen dazu: Hmmm!' },
  { id: 'nether', ...erledigt('story/enter_the_nether'),
    satz: '{wer} {ist als Erstes|sind als Erste} in den Nether gestolpert. Hauptsache warm.' },
  { id: 'netherite', ...erledigt('nether/netherite_armor'),
    satz: '{wer} {hat|haben} sich als Erstes von Kopf bis Fuß in Netherit geworfen. Angeberblech.' },
  { id: 'leuchtfeuer', ...erledigt('nether/create_beacon'),
    satz: '{wer} {hat|haben} als Erstes ein Leuchtfeuer angeknipst. Die Angeberei sieht man jetzt kilometerweit.' },
  { id: 'totem', ...erledigt('adventure/totem_of_undying'),
    satz: '{wer} {hat|haben} als Erstes den Tod mit einem Totem ausgetrickst. War eigentlich schon vorbei.' },
  { id: 'end', ...erledigt('story/enter_the_end'),
    satz: '{wer} {ist als Erstes|sind als Erste} ins End gehüpft. Mitten ins Nichts.' },
  { id: 'elytra', ...erledigt('end/elytra'),
    satz: '{wer} {hat|haben} sich als Erstes Flügel umgeschnallt. Zu Fuß gehen ist jetzt unter Niveau.' },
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

// Tagesgenaue Funde stehen am Ende ihres letzten möglichen Tages
const wannMs = (e) => Date.parse(e.zeit ?? `${e.bis}T00:00:00+01:00`);

export function baueZuerst({ fortschritte, sicherungen = [], statistiken = new Map(), start, jetzt, sichtbar }) {
  const quellen = { fortschritte, sicherungen, statistiken, start, jetzt, sichtbar };
  return ZUERST.flatMap((d) => {
    const fund = d.zaehler ? ausZaehler(d, quellen) : ausFortschritten(d, quellen);
    if (!fund) return [];
    const mehrere = fund.uuids.length > 1 ? 2 : 1;
    return [{ id: d.id, satz: d.satz.replace(/\{([^{}|]+)\|([^{}|]+)\}/g, (...m) => m[mehrere]), ...fund }];
  }).sort((a, b) => wannMs(a) - wannMs(b));
}
