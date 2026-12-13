import test from 'node:test';
import assert from 'node:assert/strict';
import { finde, trefferHtml } from './web/wo.js';
import { seiteHtml } from './web/bauwerke.js';

const farm = (id, name, raten, extra = {}) => ({
  id, art: 'farm', name, typ: 'Farm', x: id, y: 64, z: 2, dimension: 'oberwelt', nutzung: 'frei', rate: null, erbauer: ['Anna'], bilder: [], discord: 'https://discord.com/channels/1/2', raten, ...extra,
});
const r = (item, name, menge, gemessen = false) => ({ item, name, menge, gemessen });
const BARREN = farm(1, 'Barrenfarm', [r('iron_ingot', 'Eisenbarren', 3000, true), r('xp', 'Erfahrung (XP)', 500)]);
const BLOCK = farm(2, 'Blockfarm', [r('iron_block', 'Eisenblock', 1000)]); // = 9000 Barren
const OFFEN = farm(3, 'Neue Farm', [r('iron_ingot', 'Eisenbarren', null)]);
const GRILL = farm(4, 'Grill', [r('cooked_porkchop', 'Gebratenes Schweinefleisch', 700), r('carrot', 'Karotte', 900)]);
const ALT = farm(5, 'Opas Eisenfarm', [], { typ: 'Eisenfarm', rate: 'viel' });
const HAUS = { ...farm(6, 'Eisenpalast', []), art: 'gebaeude' };
const ALLE = [OFFEN, BARREN, BLOCK, GRILL, ALT, HAUS];
const namen = (gruppe) => gruppe.treffer.map((t) => t.bauwerk.name);

test('höchste Rate zuerst, Blöcke zählen in Barren, „wird gemessen“ am Ende', () => {
  const { gruppen } = finde(ALLE, 'eisen');
  assert.deepEqual(gruppen.map((g) => g.titel), ['Eisen']);
  assert.deepEqual(namen(gruppen[0]), ['Blockfarm', 'Barrenfarm', 'Neue Farm']);
});

test('Suche nach dem verarbeiteten Item findet die ganze Sorte, Groß und Klein egal', () => {
  assert.deepEqual(namen(finde(ALLE, 'eisenblock').gruppen[0]), ['Blockfarm', 'Barrenfarm', 'Neue Farm']);
  assert.deepEqual(finde(ALLE, 'EISEN').gruppen.map((g) => g.titel), ['Eisen']);
  assert.deepEqual(finde(ALLE, 'gebraten').gruppen.map((g) => g.titel), ['Schweinefleisch']);
});

test('Kategorien: Essen auch verarbeitet, XP', () => {
  assert.deepEqual(finde(ALLE, 'essen').gruppen.map((g) => g.titel).sort(), ['Karotte', 'Schweinefleisch']);
  assert.deepEqual(namen(finde(ALLE, 'XP').gruppen[0]), ['Barrenfarm']);
});

test('alte Farmen ohne Item-Angaben stehen gesondert, Gebäude nie', () => {
  assert.deepEqual(finde(ALLE, 'eisen').ohneAngabe.map((b) => b.name), ['Opas Eisenfarm']);
  assert.deepEqual(finde(ALLE, '  '), { gruppen: [], ohneAngabe: [] });
});

test('ohne Feld „raten“ (Bot noch alt) geht die Seite trotzdem', () => {
  const { raten, ...alt } = ALT;
  assert.deepEqual(finde([alt], 'eisen').ohneAngabe.length, 1);
  assert.match(trefferHtml([alt], 'eisen', false), /Opas Eisenfarm/);
});

test('Treffer zeigen Rate, Nutzung, Wegpunkt und Kartenlink; Eingaben entschärft', () => {
  const html = trefferHtml([{ ...BLOCK, name: '<img src=x>', nutzung: 'privat' }], 'eisen', true);
  assert.match(html, /1\.000 Eisenblock\/h/);
  assert.match(html, /9\.000\/h/);
  assert.match(html, /Finger weg/);
  assert.match(html, /xaero-waypoint:/);
  assert.match(html, /href="\/karte\/#oberwelt:2:64:2:/);
  assert.ok(!html.includes('<img'));
  assert.ok(!trefferHtml([BLOCK], 'eisen', false).includes('/karte/'));
  assert.match(trefferHtml([BLOCK], '"><script>', false), /Nichts gefunden/);
  assert.ok(!trefferHtml([BLOCK], '"><script>', false).includes('<script>'));
});

test('Bauwerke-Seite hat den Reiter und das Suchfeld', () => {
  assert.match(seiteHtml({ bauwerke: ALLE, karte: false }), /href="#\/bauwerke\/wo"/);
  const html = seiteHtml({ bauwerke: ALLE, karte: false }, 'wo');
  assert.match(html, /data-wo\b/);
  assert.match(html, /data-kategorie="Essen"/);
});
