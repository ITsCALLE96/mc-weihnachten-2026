import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFINITIONEN, baueAufgaben, spielerStand, baueAchievements, kriteriumName } from './achievements.mjs';

const biome = DEFINITIONEN['adventure/adventuring_time'].map((g) => g[0]);

test('Soll-Liste: 56 Biome, 41 Mobs, 26 Tiere, keine Rezepte', () => {
  assert.equal(biome.length, 56);
  assert.equal(DEFINITIONEN['adventure/kill_all_mobs'].length, 41);
  assert.equal(DEFINITIONEN['husbandry/bred_all_animals'].length, 26);
  assert.ok(!Object.keys(DEFINITIONEN).some((k) => k.startsWith('recipes/')));
});

test('Teilfortschritt: erledigte Gruppen, OR-Gruppen zählen mit einem Treffer', () => {
  const json = {
    'minecraft:adventure/adventuring_time': { done: false, criteria: { 'minecraft:plains': 'x', 'minecraft:desert': 'x' } },
    'minecraft:adventure/salvage_sherd': { done: false, criteria: { desert_well: 'x' } },
    'minecraft:story/mine_stone': { done: true, criteria: {} },
    'minecraft:recipes/foo': { done: true, criteria: {} },
  };
  const s = spielerStand(json);
  assert.equal(s.teil['adventure/adventuring_time'].length, 2);
  assert.deepEqual(s.teil['adventure/salvage_sherd'], [0]);
  assert.deepEqual(s.erledigt, ['story/mine_stone']);
});

test('Ausgeblendete fehlen im Paket', () => {
  const p = baueAchievements({ fortschritte: new Map([['a', {}], ['b', {}]]), sichtbar: (u) => u === 'a', de: {} });
  assert.deepEqual(Object.keys(p.spieler), ['a']);
});

test('Namen: Biome deutsch, Mobs aus der Sprachdatei, Rückfall auf die Kennung', () => {
  assert.equal(kriteriumName('adventure/adventuring_time', 'minecraft:plains'), 'Ebene');
  assert.equal(kriteriumName('adventure/kill_all_mobs', 'minecraft:zombie', { 'entity.minecraft.zombie': 'Zombie' }), 'Zombie');
  assert.equal(kriteriumName('adventure/kill_all_mobs', 'minecraft:unbekannt'), 'unbekannt');
  const fehlt = baueAufgaben({}).filter((a) => a.teil).flatMap((a) => a.teil).filter((n) => /^[a-z_:]+$/.test(n) && !/^(Eines)/.test(n));
  // ohne Sprachdatei nur Mobs/Essen roh, Biome und Varianten müssen übersetzt sein
  assert.ok(!baueAufgaben({}).find((a) => a.id === 'adventure/adventuring_time').teil.some((n) => /_/.test(n)), fehlt.join());
});
