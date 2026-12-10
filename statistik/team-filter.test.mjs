import test from 'node:test';
import assert from 'node:assert/strict';
import { teamFilter, istTeam } from './web/verlauf.js';

const teams = { liste: [{ kuerzel: 'A', name: 'Anton', konten: ['u1', 'u2', 'weg'] }, { kuerzel: 'B', name: 'Berta', konten: ['weg'] }] };

test('Team-Filter: nur Mitglieder, die es in den Daten gibt; leere Teams fehlen', () => {
  assert.deepEqual(teamFilter(teams, ['u1', 'u2', 'u3']), [{ kuerzel: 'A', name: 'Anton', ids: ['u1', 'u2'] }]);
  assert.deepEqual(teamFilter(undefined, ['u1']), []);
});

test('Team-Filter: aktiv nur, wenn genau dieses Team gewählt ist', () => {
  assert.equal(istTeam(['u2', 'u1'], ['u1', 'u2']), true);
  assert.equal(istTeam(['u1'], ['u1', 'u2']), false);
  assert.equal(istTeam(null, ['u1']), false);
});
