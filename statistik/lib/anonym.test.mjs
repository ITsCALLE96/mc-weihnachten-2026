// Neue Regel ab 07.12.: Ausgeblendete zählen anonym in den Summen mit, bleiben sonst unsichtbar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { werteAus } from './auswertung.mjs';
import { Sichtbarkeit, istAnonym, neueAnonymId } from './sichtbarkeit.mjs';
import { ausBerlin } from './zeit.mjs';
import { SPRACHE } from './testsprache.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const NEU = '22222222-2222-4222-8222-222222222222';
const ALT = '33333333-3333-4333-8333-333333333333';
const t = (h) => ausBerlin('2026-12-06', h, 0, 0);
const vorher = Date.parse('2026-12-20T12:00:00+01:00');
const nachher = Date.parse('2026-12-31T00:00:01+01:00');

function ordner({ altfaelle = true } = {}) {
  const o = mkdtempSync(join(tmpdir(), 'anonym-'));
  writeFileSync(join(o, 'sichtbarkeit.json'), JSON.stringify({ ausgeblendet: [NEU, ALT] }));
  if (altfaelle) writeFileSync(join(o, 'altfaelle.json'), JSON.stringify({ bis: '2026-12-31T00:00:00+01:00', uuids: [ALT] }));
  return o;
}
async function sicht(o, mit = true) {
  const s = new Sichtbarkeit(join(o, 'sichtbarkeit.json'), { altfaelle: mit ? join(o, 'altfaelle.json') : null });
  await s.lade();
  return s;
}

test('Zufalls-ID: UUID-Form, erkennbar, jedes Mal anders', () => {
  const a = neueAnonymId();
  assert.match(a, /^ffffffff-ffff-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(istAnonym(a));
  assert.ok(!istAnonym(A));
  assert.notEqual(a, neueAnonymId());
});

test('zählt mit: neu Ausgeblendete sofort, Altfälle erst ab dem 31.12.; Anonym-IDs immer, aber nie sichtbar', async () => {
  const s = await sicht(ordner());
  assert.ok(s.zaehltMit(A, vorher));
  assert.ok(s.zaehltMit(NEU, vorher));
  assert.ok(!s.zaehltMit(ALT, vorher));
  assert.ok(s.zaehltMit(ALT, nachher));
  const anon = neueAnonymId();
  assert.ok(s.zaehltMit(anon, vorher));
  assert.ok(!s.istSichtbar(anon));
  assert.ok(!s.istSichtbar(NEU));
});

test('ohne lesbare Altfall-Liste gilt die alte Regel (niemand Ausgeblendetes zählt)', async () => {
  for (const s of [await sicht(ordner({ altfaelle: false })), await sicht(ordner(), false)]) {
    assert.ok(!s.zaehltMit(NEU, nachher));
    assert.ok(!s.zaehltMit(ALT, nachher));
    assert.ok(s.zaehltMit(A, nachher));
  }
});

function eingabe(zaehltMit) {
  const st = (tode, tisch) => ({ 'custom:deaths': tode, 'crafted:crafting_table': tisch });
  return {
    statistiken: new Map([[A, st(1, 2)], [NEU, st(10, 20)], [ALT, st(100, 200)]]),
    namen: new Map([[A, 'Steve'], [NEU, 'Neuling'], [ALT, 'Altfall']]),
    ereignisse: [
      { zeit: t(10), typ: 'join', uuid: A, text: 'x' }, { zeit: t(11), typ: 'quit', uuid: A, text: 'x' },
      { zeit: t(10), typ: 'join', uuid: NEU, text: 'x' }, { zeit: t(12), typ: 'quit', uuid: NEU, text: 'x' },
    ],
    sichtbar: (u) => u === A, zaehltMit, sprache: SPRACHE, jetzt: t(20),
  };
}

test('Summen enthalten die Mitzählenden, Listen und Namen nicht', () => {
  const d = werteAus(eingabe((u) => u !== ALT));
  assert.equal(d.gesamt.tode, 11);
  assert.equal(d.gesamt.spieler, 1);
  assert.equal(d.zusammen.find((z) => z.id === 'tode').zahl, '11');
  assert.equal(d.zusammen.find((z) => z.id === 'hergestellt').zahl, '22');
  assert.deepEqual(d.spieler.map((s) => s.uuid), [A]);
  const tag = d.tage.find((x) => x.datum === '2026-12-06');
  assert.deepEqual(tag.min, { [A]: 60 });
  assert.equal(tag.anonym, 120);
  const text = JSON.stringify(d);
  for (const verboten of [NEU, ALT, 'Neuling', 'Altfall']) assert.ok(!text.includes(verboten), verboten);
});

test('ohne zaehltMit wie bisher: nur Sichtbare', () => {
  const d = werteAus(eingabe(undefined));
  assert.equal(d.gesamt.tode, 1);
  assert.equal(d.tage[0].anonym, undefined);
});
