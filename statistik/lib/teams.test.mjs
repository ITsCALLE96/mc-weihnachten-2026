import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leseClans, baueTeams } from './teams.mjs';
import { Instanz } from './quellen.mjs';
import { Sichtbarkeit } from './sichtbarkeit.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const A2 = '00000000-0000-0000-0009-01fe1e526c44'; // Bedrock-Konto derselben Person wie A

function luckperms() {
  const o = mkdtempSync(join(tmpdir(), 'lp-'));
  mkdirSync(join(o, 'groups'));
  mkdirSync(join(o, 'users'));
  writeFileSync(join(o, 'groups', 'default.yml'), 'name: default\n');
  writeFileSync(join(o, 'groups', 'clan-nord.yml'), `name: clan-nord
prefixes:
- '&3[NORD]':
    priority: 100
meta:
- clan.einladung.${C}:
    value: '2026-12-20T00:00:00Z|123456789012345678'
- clan.farbe:
    value: dark_aqua
- clan.gegruendet:
    value: '2026-12-03T21:01:43.520385370Z'
- clan.leiter:
    value: ${A}
- clan.mod.${B}:
    value: '2026-12-04T10:00:00Z'
- clan.name:
    value: 'Jan''s Nordmänner'
`);
  const user = (uuid, name, parents, seit) => writeFileSync(join(o, 'users', `${uuid}.yml`),
    `uuid: ${uuid}\nname: ${name}\nprimary-group: default\nparents:\n${parents.map((p) => `- ${p}`).join('\n')}\n${seit ? `meta:\n- clan.seit:\n    value: '${seit}'\n` : ''}`);
  user(B, 'Berta', ['clan-nord', 'default'], '2026-12-04T09:00:00Z');
  user(A, 'Alex', ['clan-nord', 'default'], '2026-12-03T21:01:43Z');
  user(C, 'Carl', ['default']);
  return o;
}

test('Clans aus dem LuckPerms-Speicher: Kürzel, Name, Farbe, Leiter, Mods, Mitglieder nach Beitritt; keine Einladungen', () => {
  const clans = leseClans(luckperms());
  assert.deepEqual(clans, [{
    kuerzel: 'NORD', name: 'Jan\'s Nordmänner', farbe: 'dark_aqua', gegruendet: '2026-12-03T21:01:43.520385370Z', leiter: A, mods: [B],
    mitglieder: [{ uuid: A, name: 'Alex' }, { uuid: B, name: 'Berta' }],
  }]);
});

test('Clans: fehlt der Ordner, gibt es keine (null), statt eines Fehlers', () => {
  assert.equal(leseClans(join(tmpdir(), 'gibt-es-nicht-lp')), null);
});

const stat = (spielzeit, mobs, abgebaut, spenden, fortschritte) => ({ 'custom:play_time': spielzeit, 'custom:mob_kills': mobs, 'mined:stone': abgebaut, 'server:spenden': spenden, 'server:fortschritte': fortschritte });
const clan = (extra = {}) => ({
  kuerzel: 'NORD', name: 'Nord', farbe: 'gold', gegruendet: '2026-12-03T00:00:00Z', leiter: A, mods: [B],
  mitglieder: [{ uuid: A, name: 'Alex' }, { uuid: B, name: 'Berta' }, { uuid: C, name: 'Carl' }], ...extra,
});
const baue = (o = {}) => baueTeams({
  clans: [clan()],
  statistiken: new Map([[A, stat(100, 1, 10, 5, 2)], [B, stat(200, 2, 20, 0, 3)], [C, stat(400, 4, 40, 1, 4)]]),
  momente: [{ id: 'wither', uuids: [A], satz: '{wer} und der Wither', zeit: '2026-12-05T20:00:00+01:00' }, { id: 'end', uuids: ['x'], satz: 'fremd' }],
  personen: new Map(), sichtbar: () => true, zaehltMit: () => true, ...o,
});

test('Team: Leiter, Mods, Mitglieder, Summen und die Momente der Mitglieder', () => {
  const [t] = baue();
  assert.deepEqual(t.leiter, A);
  assert.deepEqual(t.mods, [B]);
  assert.deepEqual(t.mitglieder, [{ uuid: A, name: 'Alex' }, { uuid: B, name: 'Berta' }, { uuid: C, name: 'Carl' }]);
  assert.equal(t.verborgen, 0);
  assert.deepEqual(t.summen, { spielzeit: 700, mobs: 7, abgebaut: 70, spenden: 6, fortschritte: 9 });
  assert.deepEqual(t.momente.map((m) => m.id), ['wither']);
  assert.deepEqual(t.konten, [A, B, C]);
});

test('Ausgeblendete: nur als Anzahl, nirgends mit Kennung oder Name, Zahlen anonym in der Summe', () => {
  const [t] = baue({ sichtbar: (u) => u !== A });
  assert.equal(t.verborgen, 1);
  assert.equal(t.leiter, null);
  assert.deepEqual(t.mitglieder.map((m) => m.name), ['Berta', 'Carl']);
  assert.equal(t.summen.spielzeit, 700);
  assert.deepEqual(t.momente, []);
  const roh = JSON.stringify(t);
  assert.ok(!roh.includes(A) && !roh.includes('Alex'));
});

test('Wer vor der neuen Regel ausgeblendet war, zählt auch in der Team-Summe nicht mit', () => {
  const [t] = baue({ sichtbar: (u) => u !== C, zaehltMit: (u) => u !== C });
  assert.equal(t.verborgen, 1);
  assert.equal(t.summen.spielzeit, 300);
});

test('Team nur aus Ausgeblendeten: keine Summen, sonst stünden dort genau deren Zahlen', () => {
  const [t] = baue({ sichtbar: () => false });
  assert.equal(t.verborgen, 3);
  assert.equal(t.summen, null);
});

test('Java und Bedrock derselben Person: einmal in der Liste, Zahlen zusammen, Rolle gilt für beide', () => {
  const [t] = baue({
    clans: [clan({ leiter: A2, mods: [], mitglieder: [{ uuid: A2, name: '.Alex' }, { uuid: A, name: 'Alex' }] })],
    statistiken: new Map([[A, stat(100, 1, 10, 5, 2)], [A2, stat(50, 1, 1, 0, 1)]]),
    personen: new Map([[A, 'd1'], [A2, 'd1']]),
  });
  assert.deepEqual(t.mitglieder, [{ uuid: A, name: 'Alex' }]);
  assert.equal(t.leiter, A);
  assert.equal(t.summen.spielzeit, 150);
  assert.deepEqual(t.konten, [A2, A]);
  assert.ok(!JSON.stringify(t).includes('d1'), 'Discord-IDs verlassen die Auswertung nie');
});

test('Teams stehen nach Gründung, nicht nach Zahlen', () => {
  const t = baue({ clans: [clan({ kuerzel: 'NEU', gegruendet: '2026-12-09T00:00:00Z' }), clan({ kuerzel: 'ALT', gegruendet: '2026-12-01T00:00:00Z', mitglieder: [], leiter: null, mods: [] })] });
  assert.deepEqual(t.map((x) => x.kuerzel), ['ALT', 'NEU']);
});

// --- Über die Instanz, wie der Export auf VM200 --------------------------------------

async function daten({ ausgeblendet = [], clans = luckperms(), personen } = {}) {
  const wurzel = mkdtempSync(join(tmpdir(), 'teams-'));
  const stats = join(wurzel, 'smp', 'world', 'players', 'stats');
  mkdirSync(stats, { recursive: true });
  mkdirSync(join(wurzel, 'smp', 'logs'));
  writeFileSync(join(wurzel, 'smp', 'server.properties'), 'level-name=world\n');
  writeFileSync(join(stats, `${A}.json`), JSON.stringify({ stats: { 'minecraft:custom': { 'minecraft:play_time': 100 } } }));
  const sicht = join(wurzel, 'sichtbarkeit.json');
  writeFileSync(sicht, JSON.stringify({ ausgeblendet }));
  const instanz = new Instanz({ instanz: join(wurzel, 'smp'), sichtbarkeit: new Sichtbarkeit(sicht), sprache: { de: {}, en: {} }, clans });
  if (personen) instanz.personen = personen;
  return instanz.daten();
}

test('Daten: „teams“ mit Summen aus den Spielwerten, auch für Mitglieder ohne Statistik', async () => {
  const { teams } = await daten();
  assert.equal(teams.liste[0].kuerzel, 'NORD');
  assert.deepEqual(teams.liste[0].mitglieder.map((m) => m.name), ['Alex', 'Berta']);
  assert.equal(teams.liste[0].summen.spielzeit, 100);
});

test('Daten: ausgeblendet steht auch hier nirgends; ohne LuckPerms-Ordner gibt es den Bereich nicht', async () => {
  assert.ok(!/Alex|11111111-1111/.test(JSON.stringify((await daten({ ausgeblendet: [A] })).teams)));
  assert.equal((await daten({ clans: null })).teams, null);
});
