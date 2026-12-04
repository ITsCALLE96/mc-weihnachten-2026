// Verständliche Titeltexte (Pascal 04.12.): jeder Satz sagt, was gezählt wurde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BESTENLISTEN, SPRUECHE, WERT, platzEinsText } from './titel.mjs';
import { werteAus } from './auswertung.mjs';
import { SPRACHE } from './testsprache.mjs';

const liste = (id) => BESTENLISTEN.find((d) => d.id === id);
const U1 = '11111111-1111-4111-8111-111111111111';

test('jede Liste hat Satz mit {n} und eine Erklärung „So wird gezählt“', () => {
  for (const d of BESTENLISTEN) {
    assert.ok(d.satz?.includes('{n}'), `${d.id}: satz`);
    assert.ok(d.zaehlt?.length > 10, `${d.id}: zaehlt`);
  }
});

test('Platz-1-Satz: Zahl, Einheit und Spruch, kein doppelter Punkt, Einzahl bei 1', () => {
  for (const d of BESTENLISTEN) {
    for (const wert of [1, 2, 20 * 60 * 143, 20 * 3600 * 30, 150000]) {
      const t = platzEinsText(d, wert);
      assert.ok(!t.includes('..') && !t.includes('{'), `${d.id}: ${t}`);
    }
  }
  assert.equal(platzEinsText(liste('angelkoenig'), 1), '1 Fisch geangelt. Geduld hast du.');
  assert.equal(platzEinsText(liste('angelkoenig'), 1046), '1.046 Fische geangelt. Geduld hast du.');
  assert.equal(platzEinsText(liste('wachkoma'), 20 * 60 * 143), 'Seit 2 Std. 23 Min. Spielzeit nicht geschlafen. Die Phantome warten schon.');
  assert.equal(platzEinsText(liste('wackelkontakt'), 28), '28-mal den Server verlassen (auch Richtung Hub). Bis gleich!');
});

test('neue Titelnamen, Kennungen bleiben', () => {
  assert.equal(liste('wachkoma').titel, 'Nachteule');
  assert.equal(liste('wackelkontakt').titel, 'Drehtür');
  assert.equal(liste('streusalz').titel, 'Krümelspur');
});

test('Dorftratsch zählt geöffnete Handelsfenster, Abschlüsse werden nicht abgezogen', () => {
  assert.equal(WERT.dorftratsch({ 'custom:talked_to_villager': 1531, 'custom:traded_with_villager': 485 }), 1531);
});

test('Diamanten-Sprüche nennen Erze, Strecken-Spruch sagt, was passiert ist', () => {
  for (const [, t] of SPRUECHE.diamanten) assert.match(t, /\{n\} Diamanterze/);
  for (const [, t] of SPRUECHE.strecke) assert.match(t, /^\{n\} (unterwegs|zurückgelegt)/);
});

test('Auswertung liefert Erklärung und den neuen Platz-1-Satz', () => {
  const d = werteAus({
    statistiken: new Map([[U1, { 'custom:leave_game': 28 }]]), namen: new Map([[U1, 'Steve']]), ereignisse: [],
    sichtbar: () => true, sprache: SPRACHE, optionen: {}, jetzt: Date.parse('2026-12-06T20:00:00+01:00'), laeuft: true,
  });
  assert.equal(d.bestenlisten.find((b) => b.id === 'wackelkontakt').zaehlt, liste('wackelkontakt').zaehlt);
  assert.equal(d.sprueche[U1][0].text, platzEinsText(liste('wackelkontakt'), 28));
});

test('Weboberfläche: „So wird gezählt“, kein Punkt hinter einer Zeitangabe', () => {
  const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('So wird gezählt'));
  assert.doesNotMatch(app, /fmt\.(minuten|zeit)\([^`{}]*\)\)?\}\./);
});

test('Die großen Acht tragen alle einen frechen Untertitel statt „Meiste …“', () => {
  const haupt = BESTENLISTEN.filter((d) => d.gruppe === 'haupt');
  assert.equal(haupt.length, 8);
  for (const d of haupt) assert.doesNotMatch(d.unter, /^Meiste/, d.id);
  assert.equal(liste('dauerzocker').unter, 'Draußen soll es übrigens auch schön sein.');
});
