import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wannText, satzHtml } from './web/zuerst.js';

test('Zeitpunkt mit Uhrzeit, in Berliner Zeit', () => {
  assert.equal(wannText({ zeit: '2026-12-05T20:48:12+01:00' }), 'Sa., 05.12. um 20:48 Uhr');
  // kurz nach Mitternacht bleibt der Berliner Tag
  assert.equal(wannText({ zeit: '2026-12-06T00:10:00+01:00' }), 'So., 06.12. um 00:10 Uhr');
});

test('Nur tagesgenau: Zeitraum oder einzelner Tag, ohne erfundene Uhrzeit', () => {
  assert.equal(wannText({ von: '2026-12-03', bis: '2026-12-04' }), 'zwischen 03.12. und 04.12.');
  assert.equal(wannText({ von: '2026-12-10', bis: '2026-12-10' }), 'am 10.12.');
});

test('Satz: Namen an der Stelle von {wer}, mehrere mit „und“, Satztext wird entschärft', () => {
  assert.equal(satzHtml('{wer} hat <viel> erlebt.', ['<a>A</a>']), '<a>A</a> hat &lt;viel&gt; erlebt.');
  assert.equal(satzHtml('{wer} sind da.', ['A', 'B']), 'A und B sind da.');
  assert.equal(satzHtml('{wer} sind da.', ['A', 'B', 'C']), 'A, B und C sind da.');
});
