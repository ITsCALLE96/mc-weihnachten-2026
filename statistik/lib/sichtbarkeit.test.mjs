import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Sichtbarkeit } from './sichtbarkeit.mjs';

const A = '11111111-1111-1111-1111-111111111111'; // lokal ausgeblendet
const B = '22222222-2222-2222-2222-222222222222'; // per Discord-Knopf ausgeblendet
const C = '33333333-3333-3333-3333-333333333333';

function welt({ fern = { url: 'https://bot.test/hooks/minecraft/ausgeblendet', schluessel: 'geheim-123' } } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'sicht-'));
  const lokal = join(d, 'sichtbarkeit.json');
  const fernDatei = join(d, 'sichtbarkeit-fern.json');
  writeFileSync(lokal, JSON.stringify({ ausgeblendet: [A] }));
  if (fern !== null) writeFileSync(fernDatei, typeof fern === 'string' ? fern : JSON.stringify(fern));
  const w = { lokal, fernDatei, antwort: { ausgeblendet: [B] }, aufrufe: [] };
  w.sicht = new Sichtbarkeit(lokal, {
    maxAlterMs: 0,
    fern: fernDatei,
    holeFern: async (url, schluessel) => {
      w.aufrufe.push([url, schluessel]);
      if (w.antwort instanceof Error) throw w.antwort;
      return JSON.stringify(w.antwort);
    },
  });
  return w;
}

test('fern: lokale Datei und Liste des Bots gelten zusammen', async () => {
  const w = welt();
  await w.sicht.lade();
  assert.deepEqual([A, B, C].map((u) => w.sicht.istSichtbar(u)), [false, false, true]);
  assert.deepEqual(w.aufrufe, [['https://bot.test/hooks/minecraft/ausgeblendet', 'geheim-123']]);
});

test('fern: ohne Einrichtungsdatei gilt nur die lokale Datei', async () => {
  const w = welt({ fern: null });
  await w.sicht.lade();
  assert.deepEqual([A, B].map((u) => w.sicht.istSichtbar(u)), [false, true]);
  assert.equal(w.aufrufe.length, 0);
});

test('fern: nie erreicht heißt niemand sichtbar', async () => {
  const w = welt();
  w.antwort = new Error('HTTP 503');
  await w.sicht.lade();
  assert.equal(w.sicht.ausgeblendet, null);
  assert.equal(w.sicht.istSichtbar(C), false);
  assert.match(w.sicht.letzterFehler.message, /503/);
});

test('fern: bei Ausfall bleibt die letzte Liste, lokale Änderungen wirken trotzdem', async () => {
  const w = welt();
  await w.sicht.lade(1);
  w.antwort = new Error('weg');
  writeFileSync(w.lokal, JSON.stringify({ ausgeblendet: [C] }));
  await w.sicht.lade(2);
  assert.deepEqual([A, B, C].map((u) => w.sicht.istSichtbar(u)), [true, false, false]);
});

test('fern: wieder zeigen wirkt beim nächsten Laden', async () => {
  const w = welt();
  await w.sicht.lade(1);
  w.antwort = { ausgeblendet: [] };
  await w.sicht.lade(2);
  assert.equal(w.sicht.istSichtbar(B), true);
});

test('fern: kaputte Einrichtungsdatei sperrt und verrät den Schlüssel nicht', async () => {
  const w = welt({ fern: '{"schluessel":"geheim-123", kaputt' });
  await w.sicht.lade();
  assert.equal(w.sicht.ausgeblendet, null);
  assert.doesNotMatch(w.sicht.letzterFehler.message, /geheim/);
});

test('fern: Standardabruf schickt den Schlüssel als Bearer und lehnt Fehlerstatus ab', async (t) => {
  const w = welt();
  const sicht = new Sichtbarkeit(w.lokal, { maxAlterMs: 0, fern: w.fernDatei });
  let kopf;
  t.mock.method(globalThis, 'fetch', async (_url, o) => {
    kopf = o.headers.Authorization;
    return new Response('{"ausgeblendet":[]}', { status: 401 });
  });
  await sicht.lade();
  assert.equal(kopf, 'Bearer geheim-123');
  assert.equal(sicht.ausgeblendet, null);
});
