import test from 'node:test';
import assert from 'node:assert/strict';
import { ausschnitt, kennzahlen } from './web/admin.js';

const s = (stunde, spieler, tps, ram) => ({ stunde, spieler, tps, mspt: 10, ram });
const DATEN = [s('2026-12-08 22', 2, 20, 50), s('2026-12-09 21', 5, 14, 80), s('2026-12-09 23', 3, 19.9, 70)];

test('Zeitraum: lückenlose Stunden bis zur letzten Messung, fehlende Stunden sind leer', () => {
  const a = ausschnitt(DATEN, 1);
  assert.equal(a.length, 24);
  assert.equal(a[0].stunde, '2026-12-09 00');
  assert.equal(a.at(-1).stunde, '2026-12-09 23');
  assert.equal(a.at(-3).spieler, 5);
  assert.equal(a.at(-2).spieler, null);
  assert.equal(a.at(-2).stunde, '2026-12-09 22');
});

test('Zeitraum „alles“ beginnt bei der ersten Messung; ohne Daten leer', () => {
  const a = ausschnitt(DATEN, null);
  assert.deepEqual([a[0].stunde, a.at(-1).stunde, a.length], ['2026-12-08 22', '2026-12-09 23', 26]);
  assert.deepEqual(ausschnitt([], 3), []);
});

test('Kennzahlen: meiste Spieler, schlechteste TPS, Stunden mit Rucklern, höchster RAM', () => {
  assert.deepEqual(kennzahlen(ausschnitt(DATEN, null)), { spieler: 5, tps: 14, ruckelStunden: 1, ram: 80 });
  assert.deepEqual(kennzahlen([]), { spieler: null, tps: null, ruckelStunden: 0, ram: null });
});
