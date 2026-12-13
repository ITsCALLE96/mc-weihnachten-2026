import test from 'node:test';
import assert from 'node:assert/strict';
import { UPDATES } from './lib/updates.mjs';
import { seiteHtml } from './web/updates.js';

test('alle Einträge sind für jeden sichtbar, ohne Vorschau-Kennzeichnung', () => {
  const alle = UPDATES.flatMap((x) => x.punkte);
  assert.ok(alle.some((p) => p.titel === 'Die Weltkarte'));
  assert.ok(alle.some((p) => p.titel === 'Bauwerke-Forum'));
  assert.ok(!JSON.stringify(UPDATES).match(/erst|vorschau/));
});

test('neueste zuerst, kein Vorname, keine Technik in den Texten', () => {
  const tage = UPDATES.map((t) => t.datum);
  assert.deepEqual(tage, [...tage].sort().reverse());
  assert.ok(!/Pascal|spigot|config|yml|LXC|VM\d|Plugin|192\.168|grahl/i.test(JSON.stringify(UPDATES)));
});

test('Seite entschärft Eingaben', () => {
  const html = seiteHtml([{ datum: '2026-12-13', punkte: [{ titel: '<b>x</b>', text: '"y"' }] }]);
  assert.ok(!html.includes('<b>x'));
  assert.match(html, /13\.12\./);
});
