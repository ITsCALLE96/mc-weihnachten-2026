import test from 'node:test';
import assert from 'node:assert/strict';
import { zaehle, raeume, bericht, OHNE_NAME } from './besuche.mjs';
import { ausBerlin } from './zeit.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const namen = new Map([[A, 'Anna'], [B, 'Boris']]);
const am = (tag, h = 12) => ausBerlin(tag, h);

test('zählt Anmeldungen und Aufrufe je Berliner Tag und Person', () => {
  const s = { tage: {} };
  zaehle(s, { uuid: A, art: 'anmeldung', jetzt: am('2026-12-05', 18), namen });
  zaehle(s, { uuid: A, art: 'aufruf', jetzt: am('2026-12-05', 19), namen });
  zaehle(s, { uuid: A, art: 'aufruf', jetzt: am('2026-12-06', 0), namen });
  zaehle(s, { uuid: B, art: 'aufruf', jetzt: am('2026-12-05', 20), namen });
  const r = bericht(s, am('2026-12-06'), namen);
  assert.deepEqual(r.tage, [
    { datum: '2026-12-06', anmeldungen: 0, aufrufe: 1, personen: 1, ohneName: false },
    { datum: '2026-12-05', anmeldungen: 1, aufrufe: 2, personen: 2, ohneName: false },
  ]);
  assert.deepEqual(r.personen.map((p) => [p.name, p.anmeldungen, p.aufrufe]), [['Anna', 1, 2], ['Boris', 0, 1]]);
  assert.equal(r.personen[0].zuletzt, new Date(am('2026-12-06', 0)).toISOString());
  assert.equal(r.ohneName, null);
});

test('Ausgeblendete und Unbekannte zählen nur namenlos, auch ihre Kennung wird nicht gespeichert', () => {
  const s = { tage: {} };
  zaehle(s, { uuid: B, art: 'aufruf', jetzt: am('2026-12-05'), namen: new Map([[A, 'Anna']]) });
  zaehle(s, { uuid: null, art: 'anmeldung', jetzt: am('2026-12-05'), namen });
  assert.ok(!JSON.stringify(s).includes(B));
  const r = bericht(s, am('2026-12-05'), namen);
  assert.deepEqual([r.personen, r.ohneName.aufrufe, r.ohneName.anmeldungen, r.tage[0].ohneName], [[], 1, 1, true]);
});

test('Wer sich nachträglich ausblendet, wird auch rückwirkend namenlos', () => {
  const s = { tage: {} };
  zaehle(s, { uuid: A, art: 'aufruf', jetzt: am('2026-12-05'), namen });
  zaehle(s, { uuid: B, art: 'aufruf', jetzt: am('2026-12-05'), namen });
  raeume(s, am('2026-12-05'), new Map([[A, 'Anna']]));
  assert.ok(!JSON.stringify(s).includes(B));
  assert.equal(s.tage['2026-12-05'][OHNE_NAME].a, 1);
  // eine leere Spielerliste (z. B. Season-Wechsel) löscht keine Namen
  raeume(s, am('2026-12-05'), new Map());
  assert.ok(JSON.stringify(s).includes(A));
});

test('nach 90 Tagen ist alles weg', () => {
  const s = { tage: {} };
  zaehle(s, { uuid: A, art: 'aufruf', jetzt: am('2026-12-05'), namen });
  raeume(s, am('2027-03-04'), namen);
  assert.deepEqual(Object.keys(s.tage), ['2026-12-05'], 'Tag 90 bleibt');
  assert.equal(bericht(s, am('2027-03-05'), namen).tage.length, 0);
  raeume(s, am('2027-03-05'), namen);
  assert.deepEqual(s.tage, {});
});
