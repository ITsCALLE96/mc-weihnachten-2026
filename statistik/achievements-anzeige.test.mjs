import test from 'node:test';
import assert from 'node:assert/strict';
import { berechne, filtere, zusammenfassung } from './web/achievements.js';

const aufgaben = [
  { id: 'a/biome', kat: 'Abenteuer', titel: 'Zeit für Abenteuer', beschr: 'Biome', teil: ['Ebene', 'Pilzinsel', 'Wüste'] },
  { id: 'a/frei', kat: 'Abenteuer', titel: 'Armbrustschütze', beschr: 'Schieß was', teil: undefined },
  { id: 'b/ok', kat: 'Nether', titel: 'Fertig', beschr: 'x' },
];
const stand = { erledigt: ['b/ok'], teil: { 'a/biome': [0, 2] } };

test('Teilfortschritt trennt Geschafftes und Fehlendes', () => {
  const z = berechne(aufgaben, stand);
  assert.deepEqual(z[0].teil, { gesamt: 3, da: ['Ebene', 'Wüste'], fehlt: ['Pilzinsel'] });
  assert.equal(z[1].teil, null);
  assert.deepEqual(zusammenfassung(z), { fertig: 1, gesamt: 3 });
});

test('Erledigte Sammel-Aufgabe zeigt alles als geschafft; Spieler ohne Datei: alles offen', () => {
  const z = berechne(aufgaben, { erledigt: ['a/biome'], teil: {} });
  assert.deepEqual(z[0].teil.fehlt, []);
  assert.equal(berechne(aufgaben, undefined).filter((x) => x.fertig).length, 0);
});

test('Filter: Status und Suche (ohne Akzente und Großschreibung, auch in Teilnamen)', () => {
  const z = berechne(aufgaben, stand);
  assert.deepEqual(filtere(z, { status: 'offen' }).map((x) => x.id), ['a/biome', 'a/frei']);
  assert.deepEqual(filtere(z, { status: 'fertig' }).map((x) => x.id), ['b/ok']);
  assert.equal(filtere(z, { status: 'alle' }).length, 3);
  assert.deepEqual(filtere(z, { status: 'offen', suche: 'PILZ' }).map((x) => x.id), ['a/biome']);
  assert.deepEqual(filtere(z, { status: 'alle', suche: 'armbrustschutze' }).map((x) => x.id), ['a/frei']);
});
