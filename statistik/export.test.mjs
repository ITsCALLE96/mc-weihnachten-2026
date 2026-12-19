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

test('Teams: Mitglieder ohne Statistik bekommen einen Kopf, zwei Konten einer Person erscheinen einmal, ohne Discord-ID', async () => {
  const lp = join(ordner, 'luckperms');
  mkdirSync(join(lp, 'groups'), { recursive: true });
  mkdirSync(join(lp, 'users'));
  writeFileSync(join(lp, 'groups', 'clan-nord.yml'), `name: clan-nord\nmeta:\n- clan.name:\n    value: Nord\n- clan.leiter:\n    value: ${erster.uuid}\n`);
  const neu = '00000000-0000-0000-0009-000000000001';
  const fremd = '99999999-9999-4999-8999-999999999999';
  for (const [uuid, name] of [[erster.uuid, erster.name], [neu, '.Zweitkonto'], [fremd, 'Neuling'], [wanda.uuid, wanda.name]]) {
    writeFileSync(join(lp, 'users', `${uuid}.yml`), `uuid: ${uuid}\nname: ${name}\nparents:\n- clan-nord\n`);
  }
  const liste = join(ordner, 'zwei-konten.json');
  writeFileSync(liste, JSON.stringify({ eintraege: [{ discord: '111111111111111111', uuid: erster.uuid }, { discord: '111111111111111111', uuid: neu }] }));
  const p = await erzeugeExport({ ...optionen, whitelist: liste, clans: lp }).paket();
  const [team] = p.season.teams.liste;
  assert.deepEqual(team.mitglieder.map((m) => m.name).sort(), [erster.name, 'Neuling'].sort());
  assert.equal(team.verborgen, 1);
  assert.ok(p.koepfe[fremd]);
  assert.ok(!(wanda.uuid in p.koepfe));
  assert.ok(!/111111111111111111|Zweitkonto"/.test(JSON.stringify(p.season)));
  assert.ok(!JSON.stringify(p.season).includes(wanda.uuid));
});

test('Admin-Daten stehen getrennt im Paket, nie in den Anzeigedaten, und nur mit --learnings', async () => {
  const learnings = join(ordner, 'learnings.md');
  writeFileSync(learnings, '## 2026-12-01 · NUR-FUER-ADMIN\n- Was: etwas.\n');
  const p = await erzeugeExport({ ...optionen, learnings, tmp: ordner }).paket();
  assert.equal(p.admin.learnings[0].titel, 'NUR-FUER-ADMIN');
  assert.deepEqual([p.admin.leistung, p.admin.antiCheat, p.admin.neustarts], [[], null, []]);
  assert.ok(!JSON.stringify([p.season, p.allzeit]).includes('NUR-FUER-ADMIN'));
  assert.equal((await erzeugeExport(optionen).paket()).admin, undefined);
});

test('Achievements: nur Sichtbare, getrennt von den Anzeigedaten', async () => {
  const p = await erzeugeExport(optionen).paket();
  assert.ok(p.achievements.aufgaben.length > 100);
  assert.ok(Object.keys(p.achievements.spieler).length >= 1);
  assert.ok(!(wanda.uuid in p.achievements.spieler));
  assert.ok(!JSON.stringify(p.achievements).includes(wanda.uuid));
});
