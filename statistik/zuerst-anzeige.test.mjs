import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wannText, neueste } from './web/zuerst.js';

test('Zeitpunkt mit Uhrzeit, in Berliner Zeit', () => {
  assert.equal(wannText({ zeit: '2026-12-05T20:48:12+01:00' }), 'Sa., 05.12. um 20:48 Uhr');
  // kurz nach Mitternacht bleibt der Berliner Tag
  assert.equal(wannText({ zeit: '2026-12-06T00:10:00+01:00' }), 'So., 06.12. um 00:10 Uhr');
});

test('Nur tagesgenau: Zeitraum oder einzelner Tag, ohne erfundene Uhrzeit', () => {
  assert.equal(wannText({ von: '2026-12-03', bis: '2026-12-04' }), 'zwischen 03.12. und 04.12.');
  assert.equal(wannText({ von: '2026-12-10', bis: '2026-12-10' }), 'am 10.12.');
});

test('Startseite: die zuletzt vergebenen zuerst, offene nie', () => {
  const l = [
    { id: 'a', uuids: ['u'], zeit: '2026-12-01T10:00:00+01:00' },
    { id: 'b', uuids: [] },
    { id: 'c', uuids: ['u'], von: '2026-12-06', bis: '2026-12-07' },
    { id: 'd', uuids: ['u'], zeit: '2026-12-05T10:00:00+01:00' },
  ];
  assert.deepEqual(neueste(l, 2).map((e) => e.id), ['c', 'd']);
});
