// Anonymisierung im Statistik-Archiv: nur Testkopien in einem Temp-Ordner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { anonymisiere, legeAltfaelleAn } from '../anonymisieren.mjs';
import { schreibeTar, leseTar, letzterSchnappschuss } from './seasons.mjs';
import { istAnonym } from './sichtbarkeit.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const NEU = '22222222-2222-4222-8222-222222222222';
const ALT = '00000000-0000-0000-0009-000000000333';
const vorher = Date.parse('2026-12-20T12:00:00+01:00');
const nachher = Date.parse('2026-12-31T04:20:00+01:00');
const ohne = (u) => u.replaceAll('-', '');
const gz = (zeilen) => gzipSync(zeilen.join('\n'));

function aufbau() {
  const w = mkdtempSync(join(tmpdir(), 'anon-archiv-'));
  const archiv = join(w, 'archiv');
  const season = join(archiv, 'weihnachten-2026');
  for (const o of ['schnappschuesse', 'logs/paper', 'logs/velocity']) mkdirSync(join(season, o), { recursive: true });
  mkdirSync(join(archiv, 'last'));
  mkdirSync(join(w, 'smp'));
  mkdirSync(join(w, 'koepfe'));
  const usercache = JSON.stringify([{ name: 'Steve', uuid: A }, { name: 'Neuling_7', uuid: NEU }, { name: '.AltBed', uuid: ALT }]);
  const stand = ['stufe: 2', 'gesamt-spender:', `  ${A}: 5`, `  ${NEU}: 7`, `  ${ALT}: 9`, 'namen:', `  ${A}: Steve`, `  ${NEU}: Neuling_7`, ''].join('\n');
  const stat = (n) => JSON.stringify({ stats: { 'minecraft:custom': { 'minecraft:deaths': n } } });
  const tar = gzipSync(schreibeTar([
    ...[[A, 1], [NEU, 10], [ALT, 100]].flatMap(([u, n]) => [
      { pfad: `2026-12-07/players/stats/${u}.json`, inhalt: stat(n) },
      { pfad: `2026-12-07/players/advancements/${u}.json`, inhalt: '{"minecraft:story/root":{"done":true}}' },
    ]),
    { pfad: '2026-12-07/usercache.json', inhalt: usercache },
    { pfad: '2026-12-07/mission-stand.yml', inhalt: stand },
  ]));
  writeFileSync(join(season, 'schnappschuesse', '2026-12-07.tar.gz'), tar);
  writeFileSync(join(season, 'schnappschuesse', '2026-12-07.tar.gz.vorher-120000'), tar);
  writeFileSync(join(season, 'logs', 'paper', '2026-12-06-1.log.gz'), gz([
    `[10:00:00 INFO]: UUID of player Neuling_7 is ${NEU}`,
    '[10:00:01 INFO]: System chat: Neuling_7 joined the game',
    '[10:05:00 INFO]: Steve was slain by neuling_7',
    '[10:06:00 INFO]: <Steve> Neuling_77 ist jemand anderes, Grüße',
    '[10:07:00 INFO]: .AltBed joined the game',
  ]));
  writeFileSync(join(season, 'logs', 'velocity', '2026-12-06-1.log.gz'), gz([`[10:00:00 INFO]: [connected player] Neuling_7 (/[IP]) has connected, ${ohne(NEU).toUpperCase()}`]));
  // Log ohne UUID-Zeile: der Name kommt nur aus dem usercache der Instanz
  writeFileSync(join(season, 'logs', 'paper', '2026-12-07-1.log.gz'), gz(['[09:00:00 INFO]: Neuling_7 left the game']));
  writeFileSync(join(season, 'chronik.json'), JSON.stringify({ eintraege: [
    { schluessel: 'erster:story/mine_diamond', text: 'Erster Diamant', uuid: NEU, name: 'Neuling_7' },
    { schluessel: 'erster:story/smelt_iron', text: 'Erstes Eisen', uuid: A, name: 'Steve' },
  ] }));
  writeFileSync(join(archiv, 'last', '2026-12-06.csv'), 'zeit,spieler\n2026-12-06 00:00,0\n');
  writeFileSync(join(archiv, 'SEASON'), 'weihnachten-2026\n');
  writeFileSync(join(w, 'smp', 'usercache.json'), usercache);
  writeFileSync(join(w, 'koepfe', `${NEU}.png`), 'x');
  writeFileSync(join(w, 'koepfe', `${A}.png`), 'x');
  writeFileSync(join(w, 'sichtbarkeit.json'), JSON.stringify({ ausgeblendet: [NEU, ALT] }));
  writeFileSync(join(w, 'altfaelle.json'), JSON.stringify({ bis: '2026-12-31T00:00:00+01:00', uuids: [ALT] }));
  const opt = { archiv, instanz: join(w, 'smp'), koepfe: join(w, 'koepfe'), sichtbarkeit: join(w, 'sichtbarkeit.json'), altfaelle: join(w, 'altfaelle.json') };
  return { w, archiv, season, opt, lauf: (mehr = {}) => anonymisiere({ ...opt, jetzt: vorher, ...mehr }) };
}

// alles Lesbare im Archiv (Namen im Tar inklusive) als ein Text, dazu die Dateinamen
function alles(ordner) {
  let text = '';
  for (const f of readdirSync(ordner, { recursive: true })) {
    const p = join(ordner, f);
    if (!statSync(p).isFile()) continue;
    text += `\n${f}\n`;
    if (/\.tar\.gz/.test(f)) for (const [name, inhalt] of leseTar(gunzipSync(readFileSync(p)))) text += `${name}\n${inhalt.toString('utf8')}\n`;
    else if (f.endsWith('.gz')) text += gunzipSync(readFileSync(p)).toString('utf8');
    else text += readFileSync(p, 'utf8');
  }
  return text;
}

const spuren = (text, uuid, name) => [uuid, ohne(uuid), name].filter((s) => text.toLowerCase().includes(s.toLowerCase()));

test('neu Ausgeblendete verschwinden überall, die anderen bleiben unberührt', async () => {
  const a = aufbau();
  const r = await a.lauf();
  assert.equal(r.spieler, 1);
  const text = alles(a.archiv);
  const ohneAndere = text.replaceAll('Neuling_77', '');
  assert.deepEqual(spuren(ohneAndere, NEU, 'Neuling_7'), []);
  assert.ok(text.includes('Neuling_77 ist jemand anderes, Grüße'), 'ähnlicher Name und Umlaute bleiben');
  assert.ok(text.includes(A) && text.includes('Steve'));
  assert.ok(text.includes(ALT) && text.includes('.AltBed'), 'Altfall vor dem Stichtag unberührt');
});

test('Zuordnung innerhalb eines Laufs einheitlich, Werte bleiben, Log passt zum Schnappschuss', async () => {
  const a = aufbau();
  await a.lauf();
  const s = letzterSchnappschuss(a.season);
  const anon = [...s.statistiken.keys()].filter(istAnonym);
  assert.equal(anon.length, 1);
  assert.equal(s.statistiken.get(anon[0])['custom:deaths'], 10);
  assert.equal(s.spenden.get(anon[0]), 7);
  assert.equal(s.fortschritte.get(anon[0]), 1);
  assert.match(s.namen.get(anon[0]), /^anon_[0-9a-f]{8}$/);
  const log = gunzipSync(readFileSync(join(a.season, 'logs', 'paper', '2026-12-06-1.log.gz'))).toString('utf8');
  assert.ok(log.includes(`UUID of player ${s.namen.get(anon[0])} is ${anon[0]}`));
  const chronik = JSON.parse(readFileSync(join(a.season, 'chronik.json'), 'utf8')).eintraege;
  assert.deepEqual([chronik[0].uuid, chronik[0].name, chronik[1].name], [anon[0], null, 'Steve']);
});

test('ab dem Stichtag auch die Altfälle, auch Bedrock-Namen', async () => {
  const a = aufbau();
  const r = await a.lauf({ jetzt: nachher });
  assert.equal(r.spieler, 2);
  assert.deepEqual(spuren(alles(a.archiv).replaceAll('Neuling_77', ''), ALT, 'AltBed'), []);
});

test('Kopfbild-Zwischenspeicher der Betroffenen wird entfernt', async () => {
  const a = aufbau();
  await a.lauf();
  assert.ok(!existsSync(join(a.w, 'koepfe', `${NEU}.png`)));
  assert.ok(existsSync(join(a.w, 'koepfe', `${A}.png`)));
});

test('zweiter Lauf ändert nichts; ein neues Log mit dem Namen wird nachgezogen', async () => {
  const a = aufbau();
  await a.lauf();
  const stand = alles(a.archiv);
  assert.equal((await a.lauf()).dateien, 0);
  assert.equal(alles(a.archiv), stand);
  writeFileSync(join(a.season, 'logs', 'paper', '2026-12-08-1.log.gz'), gz(['[09:00:00 INFO]: Neuling_7 joined the game']));
  assert.equal((await a.lauf()).dateien, 1);
  assert.deepEqual(spuren(alles(a.archiv).replaceAll('Neuling_77', ''), NEU, 'Neuling_7'), []);
});

test('Probelauf schreibt nichts', async () => {
  const a = aufbau();
  const stand = alles(a.archiv);
  const r = await a.lauf({ trocken: true });
  assert.ok(r.dateien >= 5);
  assert.equal(alles(a.archiv), stand);
  assert.ok(existsSync(join(a.w, 'koepfe', `${NEU}.png`)));
});

test('Abbruch ohne Änderung: Liste unlesbar, Altfälle fehlen, Bot nicht erreichbar, verdächtig viele', async () => {
  const a = aufbau();
  const stand = alles(a.archiv);
  await assert.rejects(a.lauf({ sichtbarkeit: join(a.w, 'fehlt.json') }), /Sichtbarkeit/);
  await assert.rejects(a.lauf({ altfaelle: join(a.w, 'fehlt.json') }), /Altfall/);
  const fern = join(a.w, 'fern.json');
  writeFileSync(fern, JSON.stringify({ url: 'https://bot.test/x', schluessel: 'k' }));
  await assert.rejects(a.lauf({ sichtbarkeitFern: fern, holeFern: async () => { throw new Error('HTTP 503'); } }), /Sichtbarkeit/);
  const viele = Array.from({ length: 4 }, (_, i) => `4444444${i}-4444-4444-8444-444444444444`);
  writeFileSync(join(a.season, 'schnappschuesse', '2026-12-08.tar.gz'), gzipSync(schreibeTar(viele.map((u) => ({ pfad: `2026-12-08/players/stats/${u}.json`, inhalt: '{}' })))));
  writeFileSync(a.opt.sichtbarkeit, JSON.stringify({ ausgeblendet: viele }));
  const stand2 = alles(a.archiv);
  await assert.rejects(a.lauf(), /mehr als die Hälfte/);
  assert.equal(alles(a.archiv), stand2);
  assert.notEqual(stand, stand2);
  assert.equal((await a.lauf({ trotzdem: true })).spieler, 4);
});

test('Altfall-Liste: einmal anlegen aus dem aktuellen Stand, nie überschreiben', async () => {
  const a = aufbau();
  const datei = join(a.w, 'neu.json');
  assert.equal(await legeAltfaelleAn({ sichtbarkeit: a.opt.sichtbarkeit, altfaelle: datei, bis: '2026-12-31T00:00:00+01:00' }), 2);
  assert.deepEqual(JSON.parse(readFileSync(datei, 'utf8')), { bis: '2026-12-31T00:00:00+01:00', uuids: [ALT, NEU].sort() });
  await assert.rejects(legeAltfaelleAn({ sichtbarkeit: a.opt.sichtbarkeit, altfaelle: datei, bis: '2027-01-01T00:00:00+01:00' }), /gibt es schon/);
});
