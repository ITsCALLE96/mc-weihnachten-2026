import test from 'node:test';
import assert from 'node:assert/strict';
import { waehle, bereich, stuecke, stufen, farben, PALETTE, GRAU, filtereEreignisse } from './web/verlauf.js';

const ALLE = ['a', 'b', 'c'];

test('Auswahl wie im Bericht: aus „alle“ heraus wählt ein Klick nur diesen, weitere kommen dazu', () => {
  assert.deepEqual(waehle(null, 'b', ALLE), ['b']);
  assert.deepEqual(waehle(['b'], 'a', ALLE), ['b', 'a']);
  assert.deepEqual(waehle(['b', 'a'], 'b', ALLE), ['a']);
});

test('Auswahl: den letzten abwählen oder alle zusammenklicken heißt wieder „alle“', () => {
  assert.equal(waehle(['a'], 'a', ALLE), null);
  assert.equal(waehle(['a', 'b'], 'c', ALLE), null);
});

test('Zeitraum: Standard ist alles, vertauschte Grenzen werden gedreht, unbekannte Tage ignoriert', () => {
  const tage = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'];
  assert.deepEqual(bereich(tage, null, null), [0, 3]);
  assert.deepEqual(bereich(tage, '2026-11-30', '2026-12-01'), [1, 2]);
  assert.deepEqual(bereich(tage, '2026-12-01', '2026-11-30'), [1, 2]);
  assert.deepEqual(bereich(tage, '2020-01-01', null), [0, 3]);
});

test('Linien: Lücken trennen die Linie, nur innerhalb des Zeitraums', () => {
  assert.deepEqual(stuecke([1, 2, null, null, 5, 6], 0, 5), [[[0, 1], [1, 2]], [[4, 5], [5, 6]]]);
  assert.deepEqual(stuecke([1, 2, null, 4, 5], 1, 3), [[[1, 2]], [[3, 4]]]);
  assert.deepEqual(stuecke([null, null], 0, 1), []);
});

test('Achse: runde Schritte ab null, die den größten Wert fassen; ganze Zahlen bleiben ganz', () => {
  assert.deepEqual(stufen(87), [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(stufen(3, true), [0, 1, 2, 3]);
  assert.deepEqual(stufen(0, true), [0, 1]);
  assert.deepEqual(stufen(41000), [0, 10000, 20000, 30000, 40000, 50000]);
});

const zehn = Array.from({ length: 10 }, (_, i) => `s${i}`);

test('Farben: feste Reihenfolge, der neunte bekommt keine erfundene Farbe, sondern Grau', () => {
  const f = farben(zehn, null);
  assert.equal(f.get('s0'), PALETTE[0]);
  assert.equal(f.get('s7'), PALETTE[7]);
  assert.equal(f.get('s8'), GRAU);
});

test('Farben: Filtern färbt niemanden um; wer sonst grau ist, bekommt in der Auswahl eine freie Farbe', () => {
  const f = farben(zehn, ['s1', 's9']);
  assert.equal(f.get('s1'), PALETTE[1]);
  assert.equal(f.get('s9'), PALETTE[0]);
});

const EREIGNISSE = [
  { tag: '2026-11-29', art: 'erfolg', uuids: ['a'], erfolge: ['Steinzeit'] },
  { tag: '2026-11-30', art: 'spende', uuids: ['b'], menge: 3 },
  { tag: '2026-12-01', art: 'erster', uuids: ['a', 'b'], satz: '{wer} waren da' },
];

test('Ereignisse: gefiltert nach Person, Art und Zeitraum; gemeinsame zählen für jeden Beteiligten', () => {
  const f = (o) => filtereEreignisse(EREIGNISSE, { spieler: null, arten: null, von: '2026-11-29', bis: '2026-12-01', ...o }).map((e) => e.art);
  assert.deepEqual(f({}), ['erfolg', 'spende', 'erster']);
  assert.deepEqual(f({ spieler: ['b'] }), ['spende', 'erster']);
  assert.deepEqual(f({ arten: ['erfolg'] }), ['erfolg']);
  assert.deepEqual(f({ von: '2026-11-30', bis: '2026-11-30' }), ['spende']);
});
