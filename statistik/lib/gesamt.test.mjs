import test from 'node:test';
import assert from 'node:assert/strict';
import { werteAus } from './auswertung.mjs';
import { ausBerlin } from './zeit.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const namen = new Map([[A, 'Anna'], [B, 'Boris']]);

function auswerten(werte, { sichtbar = () => true } = {}) {
  return werteAus({
    statistiken: new Map(Object.entries(werte)), namen, ereignisse: [], sichtbar,
    sprache: { de: { 'block.minecraft.stone': 'Stein' }, en: { 'block.minecraft.stone': 'Stone' } }, jetzt: ausBerlin('2026-12-10', 20),
  });
}
const eintrag = (d, id) => d.zusammen.find((z) => z.id === id);

test('Summen über alle sichtbaren Spieler mit passendem Vergleich', () => {
  const d = auswerten({
    [A]: { 'crafted:stick': 6000, 'custom:traded_with_villager': 100, 'custom:walk_one_cm': 50_000_000, 'mined:stone': 4000, 'used:stone': 1500 },
    [B]: { 'crafted:torch': 912, 'custom:traded_with_villager': 22, 'custom:boat_one_cm': 75_000_000, 'mined:dirt': 3500 },
  });
  assert.equal(eintrag(d, 'hergestellt').zahl, '6.912');
  assert.match(eintrag(d, 'hergestellt').text, /2 volle Doppelkisten/);
  assert.equal(eintrag(d, 'handel').zahl, '122');
  assert.equal(eintrag(d, 'strecke').zahl, '1250,0 km');
  assert.match(eintrag(d, 'strecke').text, /^Einmal Berlin–Rom/);
  assert.equal(eintrag(d, 'abgebaut').zahl, '7.500');
  assert.match(eintrag(d, 'abgebaut').text, /3 olympische Schwimmbecken/);
  assert.equal(eintrag(d, 'gebaut').zahl, '1.500');
  assert.match(eintrag(d, 'gebaut').text, /1,5 km/);
});

test('Mehrfache Strecke, kleine Werte ohne „0 Stück“, Nullwerte fehlen', () => {
  const viel = auswerten({ [A]: { 'custom:walk_one_cm': 250_000_000 } });
  assert.match(eintrag(viel, 'strecke').text, /^2-mal Berlin–Rom/);
  const wenig = auswerten({ [A]: { 'custom:walk_one_cm': 500_000, 'mined:stone': 10, 'crafted:stick': 4 } });
  for (const z of wenig.zusammen) assert.ok(!/(^|\s)0(-mal|\s)/.test(z.text), z.id + ' ' + z.text);
  assert.equal(eintrag(wenig, 'handel'), undefined);
});

test('Ausgeblendete zählen auch nicht anonym mit', () => {
  const werte = { [A]: { 'custom:traded_with_villager': 10 }, [B]: { 'custom:traded_with_villager': 999 } };
  assert.equal(eintrag(auswerten(werte, { sichtbar: (u) => u === A }), 'handel').zahl, '10');
});
