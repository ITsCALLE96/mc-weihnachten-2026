import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { leseStunden, parseLearnings, leseGrim, baueAntiCheat, baueNeustarts, leseSicherungen } from './admin.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const blob = (u) => Buffer.from(u.replaceAll('-', ''), 'hex');
const neu = () => mkdtempSync(join(tmpdir(), 'admin-'));

const KOPF = 'zeit,spieler,tps_1m,tps_5m,mspt_1m,mspt_1m_max,mspt_5s,cpu_prozent,load1,ram_belegt_mb,ram_prozent,up_mbit,down_mbit\n';

test('Leistung je Stunde: schlechteste TPS, meiste Spieler, mittleres MSPT und RAM', () => {
  const o = neu();
  writeFileSync(join(o, '2026-12-09.csv'), `${KOPF}2026-12-09 20:00,3,20.0,20.0,30.0,67,22,17,1,100,70.0,3,0
2026-12-09 20:01,5,14.5,20.0,50.0,67,22,17,1,100,80.0,3,0
2026-12-09 21:00,0,20.0,20.0,1.0,2,1,1,1,100,60.0,0,0
`);
  assert.deepEqual(leseStunden(o), [
    { stunde: '2026-12-09 20', spieler: 5, tps: 14.5, mspt: 40, ram: 75 },
    { stunde: '2026-12-09 21', spieler: 0, tps: 20, mspt: 1, ram: 60 },
  ]);
});

test('Leistung: Server aus heißt Lücke (null), nicht 0; kaputte Zeilen und fehlender Ordner stören nicht', () => {
  const o = neu();
  writeFileSync(join(o, '2026-12-09.csv'), `${KOPF}2026-12-09 04:00,,,,,,,1,1,100,30.0,0,0\nMüll\n`);
  assert.deepEqual(leseStunden(o), [{ stunde: '2026-12-09 04', spieler: null, tps: null, mspt: null, ram: 30 }]);
  assert.deepEqual(leseStunden(join(o, 'fehlt')), []);
});

test('Learnings: Datum, Titel, Was, Ursache, Lösung; neueste zuerst, Vorspann wird überlesen', () => {
  const l = parseLearnings(`# Learnings

Anleitung, die nicht angezeigt wird.

## 2026-12-06 · PS5 kam nicht rein
- Was: Bedrock-Spieler flogen raus.
- Ursache: Update von Minecraft.
- Lösung: Geyser aktualisiert.

## 2026-12-08 · Zweiter Fall
- Was: Etwas.
`);
  assert.deepEqual(l, [
    { datum: '2026-12-08', titel: 'Zweiter Fall', was: 'Etwas.', ursache: null, loesung: null },
    { datum: '2026-12-06', titel: 'PS5 kam nicht rein', was: 'Bedrock-Spieler flogen raus.', ursache: 'Update von Minecraft.', loesung: 'Geyser aktualisiert.' },
  ]);
});

function grimDb(ordner) {
  const pfad = join(ordner, 'history.v1.db');
  const db = new DatabaseSync(pfad);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE grim_players (uuid BLOB, current_name TEXT);
    CREATE TABLE grim_checks (check_id INTEGER, display TEXT);
    CREATE TABLE grim_violations (player_uuid BLOB, check_id INTEGER, vl REAL, occurred_at INTEGER);
    CREATE TABLE server_startups (started_at INTEGER, server_version TEXT, grim_version TEXT);`);
  const ms = (t) => Date.parse(t);
  db.prepare('INSERT INTO grim_players VALUES (?, ?)').run(blob(A), 'Alex');
  db.prepare('INSERT INTO grim_players VALUES (?, ?)').run(blob(B), 'Berta');
  db.exec("INSERT INTO grim_checks VALUES (1, 'Simulation'), (2, 'Reach')");
  const v = db.prepare('INSERT INTO grim_violations VALUES (?, ?, ?, ?)');
  for (const [u, c, vl, t] of [[A, 1, 3, '2026-12-09T20:00:00+01:00'], [A, 1, 9, '2026-12-09T23:30:00+01:00'], [A, 2, 1, '2026-12-10T00:30:00+01:00'],
    [B, 1, 2, '2026-12-10T08:00:00+01:00'], [A, 1, 1, '2026-10-01T08:00:00+02:00']]) v.run(blob(u), c, vl, ms(t));
  const s = db.prepare('INSERT INTO server_startups VALUES (?, ?, ?)');
  s.run(ms('2026-12-08T10:00:00+01:00'), '26.3-1', '2.3.75');
  s.run(ms('2026-12-09T10:00:00+01:00'), '26.3-1', '2.3.75');
  s.run(ms('2026-12-10T10:00:00+01:00'), '26.3-2', '2.3.75');
  return { pfad, db };
}

const JETZT = Date.parse('2026-12-10T12:00:00+01:00');

test('Anti-Cheat: gelesen aus einer Kopie, auch was erst im WAL steht', () => {
  const o = neu();
  const { pfad, db } = grimDb(o); // bleibt offen wie auf dem laufenden Server
  const tmp = join(o, 'tmp');
  mkdirSync(tmp);
  const g = leseGrim(pfad, tmp);
  db.close();
  assert.equal(g.meldungen.length, 5);
  assert.deepEqual(g.meldungen.find((m) => m.pruefung === 'Reach'), { uuid: A, name: 'Alex', pruefung: 'Reach', zeit: Date.parse('2026-12-10T00:30:00+01:00') });
  assert.equal(g.starts.length, 3);
  assert.equal(leseGrim(join(o, 'fehlt.db'), tmp), null);
});

test('Anti-Cheat: je Spieler und Tag, je Prüfung mit Zahl der Betroffenen, nur die letzten 14 Tage', () => {
  const o = neu();
  const { pfad, db } = grimDb(o);
  const a = baueAntiCheat(leseGrim(pfad, o).meldungen, { jetzt: JETZT, sichtbar: () => true });
  db.close();
  assert.equal(a.tage.length, 14);
  assert.equal(a.tage.at(-1), '2026-12-10');
  assert.deepEqual(a.spieler.map((s) => [s.name, s.gesamt, s.jeTag['2026-12-09'] ?? 0, s.jeTag['2026-12-10'] ?? 0]), [['Alex', 3, 2, 1], ['Berta', 1, 0, 1]]);
  assert.deepEqual(a.spieler[0].pruefungen, [['Simulation', 2], ['Reach', 1]]);
  assert.deepEqual(a.pruefungen, [{ name: 'Simulation', anzahl: 3, spieler: 2 }, { name: 'Reach', anzahl: 1, spieler: 1 }]);
});

test('Anti-Cheat: Ausgeblendete ohne Namen in einer gemeinsamen Zeile', () => {
  const o = neu();
  const { pfad, db } = grimDb(o);
  const a = baueAntiCheat(leseGrim(pfad, o).meldungen, { jetzt: JETZT, sichtbar: (u) => u !== A });
  db.close();
  assert.deepEqual(a.spieler.map((s) => s.name), ['Ausgeblendete', 'Berta']);
  assert.ok(!/Alex|11111111/.test(JSON.stringify(a)));
});

test('Neustarts mit Hinweis, wenn dabei eine neue Version lief', () => {
  const o = neu();
  const { pfad, db } = grimDb(o);
  const n = baueNeustarts(leseGrim(pfad, o).starts);
  db.close();
  assert.deepEqual(n.map((x) => [x.stunde, x.update]), [['2026-12-08 10', null], ['2026-12-09 10', null], ['2026-12-10 10', 'Server 26.3-2']]);
});

test('Welt-Sicherungen: letzte Zeit, Zahl in 24 Stunden und letzter Wiederherstellungstest', () => {
  const o = neu();
  const ordner = join(o, 'snapshots');
  mkdirSync(ordner);
  for (const [name, zeit] of [['a', '2026-12-08T08:05:00+01:00'], ['b', '2026-12-10T09:05:00+01:00'], ['c', '2026-12-10T11:05:00+01:00']]) {
    writeFileSync(join(ordner, name), 'x');
    utimesSync(join(ordner, name), new Date(zeit), new Date(zeit));
  }
  const probe = join(o, 'restore.json');
  writeFileSync(probe, JSON.stringify({ zeit: Date.parse('2026-11-27T18:39:00+01:00') / 1000, ok: true, text: 'Welt lädt' }));
  assert.deepEqual(leseSicherungen(ordner, probe, JETZT), {
    letzte: '2026-12-10T11:05:00+01:00', aelteste: '2026-12-08T08:05:00+01:00', anzahl: 3, in24h: 2,
    wiederherstellung: { zeit: '2026-11-27T18:39:00+01:00', ok: true, text: 'Welt lädt' },
  });
  assert.equal(leseSicherungen(join(o, 'fehlt'), probe, JETZT), null);
  assert.equal(leseSicherungen(ordner, join(o, 'fehlt'), JETZT).wiederherstellung, null);
});

test('Gepflegte Learnings-Datei: vollständig und ohne IP-Adressen, Links oder Zugangsdaten (das Repo ist öffentlich)', () => {
  const text = readFileSync(join(import.meta.dirname, '..', 'admin', 'learnings.md'), 'utf8');
  const l = parseLearnings(text);
  assert.ok(l.length >= 8);
  for (const e of l) assert.ok(e.was && e.ursache && e.loesung, e.titel);
  assert.ok(!/\d{1,3}(\.\d{1,3}){3}|https?:|webhook|passwort|token|ts\.net|grahl|pascal/i.test(text));
});
