import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baueVerlauf, WERTE } from './verlauf.mjs';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const START = Date.parse('2026-11-29T17:29:30+01:00');
const JETZT = Date.parse('2026-12-02T12:00:00+01:00');
const w = (zeit, rest = {}) => ({ 'custom:play_time': zeit, ...rest });
// Die Sicherung vom Tag D (03:50) ist der Stand am Ende von D-1
const sicherung = (datum, ...paare) => ({ datum, statistiken: new Map(paare) });
const baue = (rest = {}) => baueVerlauf({ sicherungen: [], statistiken: new Map(), fortschritte: new Map(), momente: [], start: START, jetzt: JETZT, sichtbar: () => true, sprache: { de: {} }, ...rest });

test('Werte: die großen Acht', () => {
  assert.deepEqual(WERTE.map((x) => x.id), ['spielzeit', 'spenden', 'abgebaut', 'mobs', 'strecke', 'tode', 'fortschritte', 'diamanten']);
});

test('Tage ab Eröffnung bis heute, Tageswert aus der Sicherung der folgenden Nacht, heute aus dem aktuellen Stand', () => {
  const v = baue({
    sicherungen: [sicherung('2026-11-29', [A, w(5)]), sicherung('2026-11-30', [A, w(100)]), sicherung('2026-12-01', [A, w(200)]), sicherung('2026-12-02', [A, w(300)])],
    statistiken: new Map([[A, w(350)]]),
  });
  assert.deepEqual(v.tage, ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  assert.deepEqual(v.spieler[A].spielzeit, [100, 200, 300, 350]);
});

test('Lücken bleiben Lücken: fehlende Sicherung und noch nicht dabei sind null, nie geschätzt', () => {
  const v = baue({
    sicherungen: [sicherung('2026-11-30', [A, w(100)]), sicherung('2026-12-02', [A, w(300)], [B, w(7)])],
    statistiken: new Map([[A, w(350)], [B, w(9)]]),
  });
  assert.deepEqual(v.spieler[A].spielzeit, [100, null, 300, 350]);
  assert.deepEqual(v.spieler[B].spielzeit, [null, null, 7, 9]);
});

test('Ausgeblendete stehen nirgends: keine Linie, kein Ereignis', () => {
  const v = baue({
    statistiken: new Map([[A, w(1, { 'server:spenden': 5 })], [B, w(2)]]),
    fortschritte: new Map([[A, { 'minecraft:story/mine_stone': { done: true, criteria: { x: '2026-12-01 10:00:00 +0100' } } }]]),
    momente: [{ id: 'wither', satz: '{wer} hat x.', uuids: [A], zeit: '2026-12-01T10:00:00+01:00' }],
    sprache: { de: { 'advancements.story.mine_stone.title': 'Steinzeit' } },
    sichtbar: (u) => u !== A,
  });
  assert.deepEqual(Object.keys(v.spieler), [B]);
  assert.deepEqual(v.ereignisse, []);
  assert.ok(!JSON.stringify(v).includes(A));
});

test('Erfolge: je Person und Tag gebündelt, nur mit deutschem Namen, nur seit der Eröffnung, keine Uhrzeit', () => {
  const erfolg = (zeit, done = true) => ({ done, criteria: { x: zeit } });
  const v = baue({
    statistiken: new Map([[A, w(1)]]),
    fortschritte: new Map([[A, {
      'minecraft:story/mine_stone': erfolg('2026-11-30 10:00:00 +0100'),
      'minecraft:story/iron_tools': erfolg('2026-11-30 23:59:00 +0100'),
      'minecraft:story/mine_diamond': erfolg('2026-12-01 00:01:00 +0100'),
      'minecraft:story/upgrade_tools': erfolg('2026-11-29 17:00:00 +0100'),
      'minecraft:story/lava_bucket': erfolg('2026-12-01 09:00:00 +0100', false),
      'minecraft:recipes/misc/torch': erfolg('2026-12-01 09:00:00 +0100'),
    }]]),
    sprache: { de: { 'advancements.story.mine_stone.title': 'Steinzeit', 'advancements.story.iron_tools.title': 'Ist das nicht Eisen?', 'advancements.story.mine_diamond.title': 'Diamanten!', 'advancements.story.upgrade_tools.title': 'x', 'advancements.story.lava_bucket.title': 'y' } },
  });
  assert.deepEqual(v.ereignisse, [
    { tag: '2026-11-30', art: 'erfolg', uuids: [A], erfolge: ['Steinzeit', 'Ist das nicht Eisen?'] },
    { tag: '2026-12-01', art: 'erfolg', uuids: [A], erfolge: ['Diamanten!'] },
  ]);
  assert.ok(!/\d\d:\d\d/.test(JSON.stringify(v)));
});

test('Spenden: Zuwachs je Tag; über eine Lücke hinweg wird nichts einem Tag angedichtet', () => {
  const s = (n) => w(1, n ? { 'server:spenden': n } : {});
  const v = baue({
    sicherungen: [sicherung('2026-11-30', [A, s(10)]), sicherung('2026-12-01', [A, s(10)], [B, s(4)]), /* 12-02 fehlt */],
    statistiken: new Map([[A, s(70)], [B, s(4)]]),
  });
  assert.deepEqual(v.ereignisse.filter((e) => e.art === 'spende'), [
    { tag: '2026-11-29', art: 'spende', uuids: [A], menge: 10 },
    { tag: '2026-11-30', art: 'spende', uuids: [B], menge: 4 },
  ]);
});

test('Erste Male aus den Momenten, nur mit Datum', () => {
  const v = baue({
    statistiken: new Map([[A, w(1)]]),
    momente: [
      { id: 'wither', satz: '{wer} hat den Wither besiegt.', uuids: [A], zeit: '2026-12-01T20:48:12+01:00' },
      { id: 'warden', satz: '{wer} hat x.', uuids: [A], von: '2026-11-30', bis: '2026-12-01' },
    ],
  });
  assert.deepEqual(v.ereignisse, [
    { tag: '2026-12-01', art: 'erster', uuids: [A], satz: '{wer} hat den Wither besiegt.' },
    { tag: '2026-12-01', art: 'erster', uuids: [A], satz: '{wer} hat x.' },
  ]);
});
