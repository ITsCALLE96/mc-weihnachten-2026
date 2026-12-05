import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liesHash, baueHash, sortiere, naechste, passtName, vergleichswert } from './web/sortieren.js';

test('Hash: Pfadteile und Auswahl getrennt, Umlaute und Schrägstriche in Teilen bleiben', () => {
  const h = liesHash('#/listen/wert/mined%3Astone?r=auf&sp=B%C3%A4r');
  assert.deepEqual(h.teile, ['listen', 'wert', 'mined:stone']);
  assert.equal(h.p.get('r'), 'auf');
  assert.equal(h.p.get('sp'), 'Bär');
  assert.deepEqual(liesHash('').teile, ['']);
  assert.deepEqual(liesHash('#/spieler/%E0kaputt').teile, ['spieler', '%E0kaputt']); // kaputter Link wirft nicht
});

test('Hash bauen: Vorgaben und Leeres fehlen, Rest geht verlustfrei hin und zurück', () => {
  assert.equal(baueHash('#/listen', { sort: 'zahl', r: 'ab', q: '' }, { sort: 'beteiligung', r: 'ab', q: '' }), '#/listen?sort=zahl');
  assert.equal(baueHash('#/listen', { r: 'ab' }, { r: 'ab' }), '#/listen');
  const h = baueHash('#/spieler', { sort: 'mined:stone', sp: 'a b&c' }, {});
  assert.equal(liesHash(h).p.get('sort'), 'mined:stone');
  assert.equal(liesHash(h).p.get('sp'), 'a b&c');
});

test('Sortieren: beide Richtungen, Fehlendes immer hinten, Gleichstand nach Name', () => {
  const l = [{ n: 'Cora', w: 5 }, { n: 'anna', w: 9 }, { n: 'Bert' }, { n: 'Dora', w: 5 }];
  const namen = (r) => sortiere(l, (x) => x.w, r, (x) => x.n).map((x) => x.n);
  assert.deepEqual(namen('ab'), ['anna', 'Cora', 'Dora', 'Bert']);
  assert.deepEqual(namen('auf'), ['Cora', 'Dora', 'anna', 'Bert']);
  assert.deepEqual(sortiere(l, (x) => x.n, 'auf', (x) => x.n).map((x) => x.n), ['anna', 'Bert', 'Cora', 'Dora']);
  assert.equal(l[0].n, 'Cora'); // Eingabe bleibt unverändert
});

test('Klick auf Spalte: neue Spalte mit ihrer Vorgaberichtung, zweiter Klick dreht', () => {
  assert.deepEqual(naechste({ sort: 'name', r: 'auf' }, 'zahl', 'ab'), { sort: 'zahl', r: 'ab' });
  assert.deepEqual(naechste({ sort: 'zahl', r: 'ab' }, 'zahl', 'ab'), { sort: 'zahl', r: 'auf' });
});

test('Spielersuche ohne Groß/Klein, leer passt immer', () => {
  assert.ok(passtName('ITsCALLE96', ' calle '));
  assert.ok(passtName('Anna', ''));
  assert.ok(!passtName('Anna', 'bert'));
});

test('Vergleichswert: wie angezeigt, damit cm und Ticks Stückzahlen nicht erschlagen', () => {
  assert.equal(vergleichswert('strecke', 250000), 2500); // Meter
  assert.equal(vergleichswert('zeit', 12000), 10); // Minuten
  assert.equal(vergleichswert('schaden', 200), 10); // Herzen
  assert.equal(vergleichswert(undefined, 7), 7);
});
