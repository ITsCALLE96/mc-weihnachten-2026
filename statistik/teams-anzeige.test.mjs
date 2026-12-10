import test from 'node:test';
import assert from 'node:assert/strict';
import { teamFarbe, mitgliedText } from './web/teams.js';

test('Team-Farben wie im Spiel, mit lesbarer Schrift darauf; Unbekanntes wird grau', () => {
  assert.deepEqual(teamFarbe('dark_red'), { grund: '#aa0000', schrift: '#ffffff' });
  assert.deepEqual(teamFarbe('gold'), { grund: '#ffaa00', schrift: '#12101c' });
  assert.deepEqual(teamFarbe('quatsch'), teamFarbe('gray'));
});

test('Mitgliederzahl zählt Ausgeblendete mit', () => {
  assert.equal(mitgliedText({ mitglieder: [{}], verborgen: 0 }), '1 Mitglied');
  assert.equal(mitgliedText({ mitglieder: [{}, {}], verborgen: 1 }), '3 Mitglieder');
});
