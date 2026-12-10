import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { baueZuerst, baueOffen, ZUERST } from './zuerst.mjs';
import { Instanz } from './quellen.mjs';
import { Sichtbarkeit } from './sichtbarkeit.mjs';
import { schreibeTar } from './seasons.mjs';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const C = '33333333-3333-3333-3333-333333333333';
const START = Date.parse('2026-11-29T17:29:30+01:00');
const JETZT = Date.parse('2026-12-10T12:00:00+01:00');

const mob = (m, zeit) => ({ 'minecraft:adventure/kill_all_mobs': { criteria: { [`minecraft:${m}`]: zeit }, done: false } });
const erledigt = (k, zeit, done = true) => ({ [`minecraft:${k}`]: { criteria: { x: zeit }, done } });
const baue = (fortschritte, rest = {}) => baueZuerst({ fortschritte: new Map(fortschritte), start: START, jetzt: JETZT, sichtbar: () => true, ...rest });
const finde = (liste, id) => liste.find((e) => e.id === id);

test('Auswahl: 10 bis 20 Momente, jeder als Satz über die Person; ohne Funde bleibt die Chronik leer', () => {
  assert.ok(ZUERST.length >= 10 && ZUERST.length <= 20, `${ZUERST.length}`);
  assert.equal(new Set(ZUERST.map((d) => d.id)).size, ZUERST.length);
  for (const d of ZUERST) assert.ok(d.satz.startsWith('{wer} '), d.id);
  assert.deepEqual(baue([]), []);
});

test('Chronik: nach Zeit sortiert, nicht nach Art oder Spieler', () => {
  const l = baue([[A, { ...erledigt('story/enter_the_nether', '2026-12-05 18:00:00 +0100'), ...mob('wither', '2026-12-06 20:00:00 +0100') }], [B, erledigt('story/mine_diamond', '2026-11-30 09:00:00 +0100')]],
    { sicherungen: [{ datum: '2026-12-01', statistiken: new Map([[B, { 'killed:warden': 1 }]]) }] });
  assert.deepEqual(l.map((e) => e.id), ['diamant', 'warden', 'nether', 'wither']);
});

test('Satz: Einzahl und Mehrzahl, der Platzhalter für den Namen bleibt', () => {
  const einer = baue([[A, mob('wither', '2026-12-05 20:00:00 +0100')]]);
  assert.match(finde(einer, 'wither').satz, /^\{wer\} hat als Erstes den Wither besiegt\./);
  const zwei = baue([[A, erledigt('story/enter_the_nether', '2026-12-05 18:00:00 +0100')], [B, erledigt('story/enter_the_nether', '2026-12-05 18:00:00 +0100')]]);
  assert.match(finde(zwei, 'nether').satz, /^\{wer\} sind als Erste /);
  for (const e of [...einer, ...zwei]) assert.ok(!/\|/.test(e.satz), e.satz);
});

test('Mob-Kill: das früheste Kriterium gewinnt, auch wenn „Monster gejagt“ noch nicht fertig ist', () => {
  const l = baue([[A, mob('wither', '2026-12-06 10:00:00 +0100')], [B, mob('wither', '2026-12-05 20:48:12 +0100')]]);
  const w = finde(l, 'wither');
  assert.deepEqual(w.uuids, [B]);
  assert.equal(w.zeit, '2026-12-05T20:48:12+01:00');
  assert.equal(finde(l, 'breeze'), undefined);
});

test('Meilenstein zählt nur, wenn er erledigt ist', () => {
  const l = baue([[A, erledigt('end/elytra', '2026-12-12 19:00:00 +0100', false)], [B, erledigt('story/mine_diamond', '2026-11-30 09:00:00 +0100')]]);
  assert.equal(finde(l, 'elytra'), undefined);
  assert.deepEqual(finde(l, 'diamant').uuids, [B]);
});

test('vor der Eröffnung war Aufbau-Test und zählt nicht', () => {
  const l = baue([[A, erledigt('story/mine_diamond', '2026-11-29 17:18:16 +0100')], [B, erledigt('story/mine_diamond', '2026-11-29 18:26:48 +0100')]]);
  assert.deepEqual(finde(l, 'diamant').uuids, [B]);
});

test('Ausgeblendete tauchen nicht auf: der nächste Sichtbare rückt nach, sonst fehlt der Moment', () => {
  const l = baue(
    [[A, { ...mob('wither', '2026-12-05 20:00:00 +0100'), ...erledigt('story/enter_the_nether', '2026-12-05 18:00:00 +0100') }], [B, mob('wither', '2026-12-05 21:00:00 +0100')]],
    { sichtbar: (u) => u !== A },
  );
  assert.deepEqual(finde(l, 'wither').uuids, [B]);
  assert.equal(finde(l, 'nether'), undefined);
  assert.ok(!JSON.stringify(l).includes(A));
});

test('in derselben Sekunde geschafft: alle stehen drin', () => {
  const zeit = '2026-12-03 15:49:38 +0100';
  const l = baue([[B, erledigt('adventure/hero_of_the_village', zeit)], [A, erledigt('adventure/hero_of_the_village', zeit)]]);
  assert.deepEqual(finde(l, 'held').uuids, [A, B]);
});

test('Noch keiner geschafft: nur was wirklich niemand hat, auch kein Ausgeblendeter', () => {
  const offen = (fortschritte, rest = {}) => baueOffen({ fortschritte: new Map(fortschritte), start: START, jetzt: JETZT, ...rest });
  assert.deepEqual(offen([]), ZUERST.map((d) => d.offen));
  assert.ok(ZUERST.every((d) => d.offen));
  // A ist ausgeblendet: der Wither ist trotzdem geschafft und darf nicht als offen dastehen
  const l = offen([[A, mob('wither', '2026-12-05 20:00:00 +0100')]], { sichtbar: () => false });
  assert.equal(l.length, ZUERST.length - 1);
  assert.ok(!l.includes(ZUERST.find((d) => d.id === 'wither').offen));
});

// Warden: kein Fortschritt, nur Zähler. Die Nacht-Sicherung (03:50) grenzt den Tag ein.
const toetet = (...paare) => new Map(paare.map(([u, n]) => [u, { 'killed:warden': n }]));
const sicherung = (datum, ...paare) => ({ datum, statistiken: toetet(...paare) });

test('Warden: Zeitraum zwischen der letzten Sicherung ohne und der ersten mit Treffer', () => {
  const l = baue([], {
    sicherungen: [sicherung('2026-11-30'), sicherung('2026-12-03'), sicherung('2026-12-04', [B, 1]), sicherung('2026-12-05', [B, 1], [A, 3])],
    statistiken: toetet([A, 3], [B, 1]),
  });
  const w = finde(l, 'warden');
  assert.deepEqual(w.uuids, [B]);
  assert.deepEqual([w.von, w.bis], ['2026-12-03', '2026-12-04']);
  assert.equal(w.zeit, undefined);
});

test('Warden: erst seit der letzten Sicherung → zwischen ihr und heute', () => {
  const w = finde(baue([], { sicherungen: [sicherung('2026-12-10')], statistiken: toetet([A, 1]) }), 'warden');
  assert.deepEqual([w.uuids, w.von, w.bis], [[A], '2026-12-10', '2026-12-10']);
});

test('Warden: Treffer aus Aufbau-Tests vor der Eröffnung zählen nicht, Ausgeblendete auch nicht', () => {
  const w = finde(baue([], {
    sicherungen: [sicherung('2026-11-29', [A, 1]), sicherung('2026-12-02', [A, 2], [C, 1]), sicherung('2026-12-04', [A, 2], [C, 1], [B, 1])],
    statistiken: toetet([A, 2], [C, 1], [B, 1]),
    sichtbar: (u) => u !== C,
  }), 'warden');
  assert.deepEqual([w.uuids, w.von, w.bis], [[B], '2026-12-02', '2026-12-04']);
});

// --- Über die Instanz, wie der Export auf VM200 --------------------------------------

function aufbau({ chronik = true, ausgeblendet = [] } = {}) {
  const wurzel = mkdtempSync(join(tmpdir(), 'zuerst-'));
  const smp = join(wurzel, 'smp');
  const season = join(wurzel, 'archiv', 'weihnachten-2026');
  const adv = join(smp, 'world', 'players', 'advancements');
  const stats = join(smp, 'world', 'players', 'stats');
  for (const o of [adv, stats, join(smp, 'logs'), join(season, 'schnappschuesse')]) mkdirSync(o, { recursive: true });
  writeFileSync(join(wurzel, 'archiv', 'SEASON'), 'weihnachten-2026\n');
  writeFileSync(join(smp, 'server.properties'), 'level-name=world\n');
  writeFileSync(join(smp, 'usercache.json'), JSON.stringify([{ uuid: A, name: 'Alex' }, { uuid: B, name: 'Berta' }]));
  writeFileSync(join(adv, `${A}.json`), JSON.stringify(mob('wither', '2026-12-05 20:48:12 +0100')));
  writeFileSync(join(adv, `${B}.json`), JSON.stringify(mob('wither', '2026-12-06 10:00:00 +0100')));
  const stat = (n) => JSON.stringify({ stats: { 'minecraft:killed': { 'minecraft:warden': n }, 'minecraft:custom': { 'minecraft:play_time': 100 } } });
  writeFileSync(join(stats, `${A}.json`), stat(0));
  writeFileSync(join(stats, `${B}.json`), stat(1));
  for (const [datum, n] of [['2026-12-07', 0], ['2026-12-08', 1]]) {
    writeFileSync(join(season, 'schnappschuesse', `${datum}.tar.gz`), gzipSync(schreibeTar([
      { pfad: `${datum}/players/stats/${B}.json`, inhalt: stat(n) },
      { pfad: `${datum}/players/advancements/${B}.json`, inhalt: JSON.stringify({ 'minecraft:story/mine_stone': { done: true, criteria: { x: '2026-12-06 10:00:00 +0100' } } }) },
    ])));
  }
  if (chronik) writeFileSync(join(season, 'chronik.json'), JSON.stringify({ eintraege: [{ schluessel: 'phase:start', art: 'phase', zeit: '2026-11-29T17:29:30+01:00' }] }));
  const sicht = join(wurzel, 'sichtbarkeit.json');
  writeFileSync(sicht, JSON.stringify({ ausgeblendet }));
  return new Instanz({ instanz: smp, archiv: join(wurzel, 'archiv'), sichtbarkeit: new Sichtbarkeit(sicht), sprache: { de: {}, en: {} }, jetzt: () => JETZT });
}

test('Daten: „zuerst“ ab der Eröffnung aus der Chronik, mit Fortschritten und Nacht-Sicherungen', async () => {
  const d = await aufbau().daten();
  assert.equal(d.zuerst.seit, '2026-11-29T17:29:30+01:00');
  assert.deepEqual(finde(d.zuerst.eintraege, 'wither').uuids, [A]);
  assert.equal(d.zuerst.offen.length, ZUERST.length - 2);
  const w = finde(d.zuerst.eintraege, 'warden');
  assert.deepEqual([w.uuids, w.von, w.bis], [[B], '2026-12-07', '2026-12-08']);
});

test('Daten: ausgeblendete Spieler stehen auch hier nirgends', async () => {
  const d = await aufbau({ ausgeblendet: [A] }).daten();
  assert.deepEqual(finde(d.zuerst.eintraege, 'wither').uuids, [B]);
  assert.ok(!JSON.stringify(d.zuerst).includes(A));
});

test('Daten: ohne bekannte Eröffnung gibt es den Bereich nicht (sonst zählten Aufbau-Tests)', async () => {
  assert.equal((await aufbau({ chronik: false }).daten()).zuerst, null);
});

test('Daten: „verlauf“ mit Tageswerten aus den Nacht-Sicherungen, samt Erfolgen-Zahl, und den ersten Malen', async () => {
  const { verlauf } = await aufbau().daten();
  const tag = (d) => verlauf.tage.indexOf(d);
  assert.equal(verlauf.tage[0], '2026-11-29');
  assert.equal(verlauf.spieler[B].spielzeit[tag('2026-12-06')], 100);
  assert.equal(verlauf.spieler[B].fortschritte[tag('2026-12-06')], 1);
  assert.equal(verlauf.spieler[B].spielzeit[tag('2026-12-04')], null);
  assert.ok(verlauf.ereignisse.some((e) => e.art === 'erster' && e.uuids[0] === A));
});

test('Daten: „verlauf“ ohne Ausgeblendete, ohne Eröffnung gar nicht', async () => {
  assert.ok(!JSON.stringify((await aufbau({ ausgeblendet: [A] }).daten()).verlauf).includes(A));
  assert.equal((await aufbau({ chronik: false }).daten()).verlauf, null);
});
