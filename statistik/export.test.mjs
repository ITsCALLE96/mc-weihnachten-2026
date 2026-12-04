import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, appendFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { erzeugeTestwelt } from './testdaten.mjs';
import { erzeugeExport, leseZugang } from './export.mjs';

const ordner = mkdtempSync(join(tmpdir(), 'mc-export-'));
const welt = erzeugeTestwelt(join(ordner, 'welt'));
const wanda = welt.ausgeblendet;
const erster = welt.spieler.find((s) => s !== wanda);
const whitelist = join(ordner, 'discord.json');
writeFileSync(whitelist, JSON.stringify({ stand: 'x', eintraege: [
  { discord: '111111111111111111', name: erster.name, uuid: erster.uuid, edition: 'java', gilden: ['999999999999999999'] },
  { discord: '222222222222222222', name: wanda.name, uuid: wanda.uuid, edition: 'java', gilden: ['999999999999999999'] },
  { discord: 'kaputt', name: 'x', uuid: 'y' },
] }));
// Dinge, die nie ins Paket dürfen
mkdirSync(join(welt.ziel, 'plugins', 'Serverwahl'), { recursive: true });
writeFileSync(join(welt.ziel, 'plugins', 'Serverwahl', 'homes.yml'), 'homes:\n  x: { welt: GEHEIMHOME, x: 4711.5 }\n');
appendFileSync(join(welt.ziel, 'logs', 'latest.log'), '[21:47:00 INFO]: <Gluehwein_Gero> GEHEIMCHAT bei 100 64 -200\n');
test.after(() => rmSync(ordner, { recursive: true, force: true }));

const optionen = {
  instanz: welt.ziel, sichtbarkeit: welt.sichtbarkeit, whitelist, sprache: join(import.meta.dirname, 'daten', 'sprache.json'), testmodus: true,
};

test('Paket enthält Auswertung, Köpfe und Zugangsliste', async () => {
  const p = await erzeugeExport(optionen).paket();
  assert.equal(p.version, 1);
  assert.ok(p.season.spieler.length >= 8);
  assert.equal(p.allzeit, null);
  assert.deepEqual(Object.keys(p.koepfe).sort(), p.season.spieler.map((s) => s.uuid).sort());
  assert.equal(Buffer.from(p.koepfe[erster.uuid], 'base64').toString('latin1', 1, 4), 'PNG');
  assert.deepEqual(p.zugang, [{ discord: '111111111111111111', uuid: erster.uuid }, { discord: '222222222222222222', uuid: wanda.uuid }]);
});

test('Ausgeblendete, Homes, Chat, IPs und Koordinaten stehen nicht in den Anzeigedaten', async () => {
  const p = await erzeugeExport(optionen).paket();
  const text = JSON.stringify({ season: p.season, allzeit: p.allzeit, koepfe: Object.keys(p.koepfe) });
  for (const verboten of [wanda.name, wanda.uuid, 'GEHEIMHOME', '4711.5', 'GEHEIMCHAT', '127.0.0.1', '[world]', '111111111111111111']) {
    assert.ok(!text.includes(verboten), verboten);
  }
});

test('ohne lesbare Sichtbarkeit oder Whitelist entsteht kein Paket', async () => {
  await assert.rejects(erzeugeExport({ ...optionen, sichtbarkeit: join(ordner, 'fehlt.json') }).paket(), /Sichtbarkeit/);
  await assert.rejects(erzeugeExport({ ...optionen, whitelist: join(ordner, 'fehlt.json') }).paket(), /ENOENT/);
});

test('leseZugang verwirft ungültige Einträge', () => {
  assert.equal(leseZugang(whitelist).length, 2);
});

test('per Discord-Knopf Ausgeblendete fehlen im Paket; ist der Bot nie erreicht, entsteht keines', async () => {
  const fern = join(ordner, 'sichtbarkeit-fern.json');
  writeFileSync(fern, JSON.stringify({ url: 'https://bot.test/x', schluessel: 'k' }));
  const antwort = async () => JSON.stringify({ ausgeblendet: [erster.uuid] });
  const p = await erzeugeExport({ ...optionen, sichtbarkeitFern: fern, holeFern: antwort }).paket();
  assert.ok(!JSON.stringify(p.season).includes(erster.uuid));
  assert.ok(!(erster.uuid in p.koepfe));
  const weg = async () => { throw new Error('HTTP 503'); };
  await assert.rejects(erzeugeExport({ ...optionen, sichtbarkeitFern: fern, holeFern: weg }).paket(), /Sichtbarkeit.*503/);
});
