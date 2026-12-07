import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { schreibeChronik } from '../chronik.mjs';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const z = (uhr, text) => `[${uhr}] [Server thread/INFO]: ${text}`;
const adv = (liste) => JSON.stringify({
  DataVersion: 1,
  ...Object.fromEntries(liste.map(([k, zeit, done = true]) => [`minecraft:${k}`, { criteria: { x: zeit }, done }])),
});

function aufbau() {
  const wurzel = mkdtempSync(join(tmpdir(), 'chronik-'));
  const smp = join(wurzel, 'smp');
  const season = join(wurzel, 'archiv', 'weihnachten-2026');
  for (const o of [join(smp, 'logs'), join(smp, 'plugins', 'Serverwahl'), join(smp, 'world', 'players', 'advancements'), join(season, 'logs', 'paper')]) mkdirSync(o, { recursive: true });
  writeFileSync(join(season, 'logs', 'paper', '2026-11-29-1.log.gz'), gzipSync([
    z('17:29:30', '[Serverwahl] Eröffnung: execute if score #phase lf_phase matches 0 run function x'),
    z('17:29:30', '[Serverwahl] Eröffnung: time set 0'),
  ].join('\n')));
  writeFileSync(join(season, 'logs', 'paper', '2026-12-03-1.log.gz'), gzipSync([
    z('12:27:16', '[Serverwahl] Mission: Stufe 1 geschafft'),
  ].join('\n')));
  writeFileSync(join(smp, 'logs', '2026-12-05-1.log.gz'), gzipSync([
    z('18:00:00', '[Serverwahl] Termin nether: [nether open, function leitfaden:phase/setzen_2]'),
    z('18:05:00', '[Serverwahl] Termin end (Test): [end open]'),
    z('18:06:00', '<Steve> [Serverwahl] Mission: Stufe 4 geschafft'),
  ].join('\n')));
  writeFileSync(join(smp, 'logs', 'latest.log'), z('10:00:00', '[Serverwahl] Mission: Stufe 2 geschafft'));
  writeFileSync(join(smp, 'usercache.json'), JSON.stringify([{ uuid: A, name: 'Alex' }, { uuid: B, name: 'Berta' }]));
  writeFileSync(join(smp, 'plugins', 'Serverwahl', 'mission-stand.yml'), [
    'stufe: 3', 'summe:', "  '1':", '    minecraft~cobblestone: 4096', '    minecraft~dirt: 4', "  '2':", '    minecraft~spruce_log: 10', 'namen:', "  '1': 7", '',
  ].join('\n'));
  const advOrdner = join(smp, 'world', 'players', 'advancements');
  // Alex war schon vor der Eröffnung unterwegs (Aufbau-Test): zählt nicht
  writeFileSync(join(advOrdner, `${A}.json`), adv([['story/mine_diamond', '2026-11-29 17:18:16 +0100'], ['story/enter_the_nether', '2026-12-05 18:00:33 +0100']]));
  writeFileSync(join(advOrdner, `${B}.json`), adv([['story/mine_diamond', '2026-11-30 09:00:00 +0100'], ['story/enter_the_nether', '2026-12-05 18:01:00 +0100'], ['end/kill_dragon', '2026-12-12 19:00:00 +0100', false]]));
  const datei = join(season, 'chronik.json');
  return { smp, season, datei, advOrdner, lauf: () => schreibeChronik({ smp, season, ausgabe: datei, jetzt: Date.parse('2026-12-06T12:00:00+01:00') }) };
}

const lies = (datei) => JSON.parse(readFileSync(datei, 'utf8')).eintraege;
const finde = (e, k) => e.find((x) => x.schluessel === k);

test('Phasen, Missionsstufen mit Summe und Erste, nach Zeit sortiert', () => {
  const a = aufbau();
  a.lauf();
  const e = lies(a.datei);
  assert.deepEqual(e.map((x) => x.schluessel), ['phase:start', 'erster:story/mine_diamond', 'mission:stufe-1', 'phase:nether', 'erster:story/enter_the_nether', 'mission:stufe-2']);
  assert.equal(finde(e, 'phase:start').zeit, '2026-11-29T17:29:30+01:00');
  assert.equal(finde(e, 'mission:stufe-1').summe, 4100);
  assert.equal(finde(e, 'mission:stufe-2').summe, 10);
  assert.match(finde(e, 'mission:stufe-2').zeit, /T10:00:00\+01:00$/);
});

test('Erste: nur ab Eröffnung, mit UUID und Name; nicht Erledigtes zählt nicht', () => {
  const a = aufbau();
  a.lauf();
  const e = lies(a.datei);
  assert.deepEqual([finde(e, 'erster:story/mine_diamond').uuid, finde(e, 'erster:story/mine_diamond').name], [B, 'Berta']);
  assert.equal(finde(e, 'erster:story/enter_the_nether').name, 'Alex');
  assert.equal(finde(e, 'erster:end/kill_dragon'), undefined);
  assert.equal(finde(e, 'erster:story/mine_diamond').text, 'Erster Diamant');
});

test('dauerhaft: was einmal drinsteht, bleibt, auch ohne Quellen und mit geänderter Zuordnung', () => {
  const a = aufbau();
  a.lauf();
  const stand = JSON.parse(readFileSync(a.datei, 'utf8'));
  // so sähe ein später anonymisierter Eintrag aus
  Object.assign(finde(stand.eintraege, 'erster:story/enter_the_nether'), { uuid: 'zufall-1', name: null });
  stand.eintraege.push({ schluessel: 'von-hand', zeit: '2026-12-01T00:00:00+01:00', art: 'notiz', text: 'bleibt' });
  writeFileSync(a.datei, JSON.stringify(stand));
  writeFileSync(join(a.smp, 'logs', 'latest.log'), '');
  a.lauf();
  const e = lies(a.datei);
  assert.equal(finde(e, 'erster:story/enter_the_nether').uuid, 'zufall-1');
  assert.ok(finde(e, 'mission:stufe-2'));
  assert.ok(finde(e, 'von-hand'));
  assert.equal(e.length, 7);
});

test('kaputte Chronik wird nicht überschrieben', () => {
  const a = aufbau();
  writeFileSync(a.datei, '{kaputt');
  assert.throws(() => a.lauf());
  assert.equal(readFileSync(a.datei, 'utf8'), '{kaputt');
});

test('ohne Eröffnung im Log keine Ersten (sonst zählten Aufbau-Tests)', () => {
  const a = aufbau();
  writeFileSync(join(a.season, 'logs', 'paper', '2026-11-29-1.log.gz'), gzipSync(''));
  a.lauf();
  assert.equal(lies(a.datei).filter((x) => x.art === 'erster').length, 0);
  // kommt die Eröffnung aus einem früheren Lauf, gilt sie weiter
  writeFileSync(a.datei, JSON.stringify({ eintraege: [{ schluessel: 'phase:start', zeit: '2026-11-29T17:29:30+01:00', art: 'phase', text: 'x' }] }));
  a.lauf();
  assert.ok(finde(lies(a.datei), 'erster:story/mine_diamond'));
});
