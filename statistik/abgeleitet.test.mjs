import test from 'node:test';
import assert from 'node:assert/strict';
import { ERHALTEN, erhalteneDiamanten, ergaenze } from './web/abgeleitet.js';

test('erhaltene Diamanten sind aufgesammelt minus weggeworfen', () => {
  assert.equal(erhalteneDiamanten({ 'picked_up:diamond': 90, 'dropped:diamond': 20, 'mined:diamond_ore': 30 }), 70);
});

test('mehr weggeworfen als aufgesammelt ergibt null, nicht minus', () => {
  assert.equal(erhalteneDiamanten({ 'picked_up:diamond': 3, 'dropped:diamond': 64 }), 0);
  assert.equal(erhalteneDiamanten({}), 0);
});

test('ergaenze legt den Wert samt Namen ins Datenpaket, Erze bleiben unberührt', () => {
  const daten = ergaenze({
    namen: {},
    spieler: [{ werte: { 'picked_up:diamond': 5, 'mined:diamond_ore': 2 } }, { werte: { 'custom:jump': 1 } }],
  });
  assert.equal(daten.namen[ERHALTEN], 'Diamanten erhalten');
  assert.equal(daten.spieler[0].werte[ERHALTEN], 5);
  assert.equal(daten.spieler[0].werte['mined:diamond_ore'], 2);
  assert.ok(!(ERHALTEN in daten.spieler[1].werte));
});
