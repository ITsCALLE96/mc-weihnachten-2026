import test from 'node:test';
import assert from 'node:assert/strict';
import { updatesFuer, UPDATES } from './lib/updates.mjs';
import { seiteHtml } from './web/updates.js';

const titel = (liste) => liste.flatMap((t) => t.punkte.map((p) => p.titel));

test('Bauwerke-Einträge bleiben zurück, bis der Schalter gesetzt ist; die Verwaltung sieht sie als Vorschau', () => {
  const alle = titel(updatesFuer({ bauwerke: false }));
  assert.ok(alle.includes('XP rottet sich zusammen'));
  assert.ok(!alle.some((t) => /Bauwerke|Karte|Wo krieg|Raten/.test(t)));
  assert.ok(!JSON.stringify(updatesFuer({ bauwerke: false })).includes('Forum'));
  const offen = titel(updatesFuer({ bauwerke: true }));
  assert.ok(offen.includes('Die Weltkarte'));
  const admin = updatesFuer({ bauwerke: false, admin: true }).flatMap((t) => t.punkte);
  assert.equal(admin.find((p) => p.titel === 'Die Weltkarte').vorschau, true);
  assert.equal(admin.find((p) => p.titel === 'XP rottet sich zusammen').vorschau, undefined);
});

test('neueste zuerst, kein Vorname, keine Technik in den Texten', () => {
  const tage = UPDATES.map((t) => t.datum);
  assert.deepEqual(tage, [...tage].sort().reverse());
  assert.ok(!/Pascal|spigot|config|yml|LXC|VM\d|Plugin|192\.168|grahl/i.test(JSON.stringify(UPDATES)));
});

test('Seite entschärft Eingaben und markiert die Vorschau', () => {
  const html = seiteHtml([{ datum: '2026-12-13', punkte: [{ titel: '<b>x</b>', text: '"y"', vorschau: true }] }]);
  assert.ok(!html.includes('<b>x'));
  assert.match(html, /13\.12\./);
  assert.match(html, /Vorschau/);
});
