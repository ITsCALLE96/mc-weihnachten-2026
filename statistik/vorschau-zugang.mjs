#!/usr/bin/env node
// Vorschau der Website samt Anmeldung auf dem eigenen PC: Testwelt, kein echtes Discord.
// node statistik/vorschau-zugang.mjs   → http://localhost:8092 („Mit Discord anmelden“ meldet sofort als Testspieler an)
import http from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { erzeugeTestwelt, erzeugeArchiv } from './testdaten.mjs';
import { erzeugeExport, sende } from './export.mjs';
import { starteZugang } from './zugang.mjs';

const ordner = mkdtempSync(join(tmpdir(), 'mc-vorschau-'));
const welt = erzeugeTestwelt(join(ordner, 'welt'));
const archiv = erzeugeArchiv(welt.ziel);
const ich = welt.spieler.find((s) => s.name === 'Lebkuchenlars');
const DISCORD_ID = '111111111111111111';
const whitelist = join(ordner, 'discord.json');
writeFileSync(whitelist, JSON.stringify({ eintraege: [{ discord: DISCORD_ID, uuid: ich.uuid }] }));

// ausgedachte Bauwerke anstelle des Community-Bots
const beispiel = (id, art, extra) => ({ id, art, x: 120 * id, y: 64, z: -300, dimension: 'oberwelt', nutzung: 'frei', rate: null, anleitung: null, herkunft: 'selbst', quelle: null, bilder: [], discord: 'https://discord.com/channels/1/2', ...extra });
const BAUWERKE = [
  beispiel(1, 'farm', { name: 'Eisen bis zum Abwinken', typ: 'Eisenfarm', rate: 'ca. 300 Eisen/h', anleitung: 'Am AFK-Platz stehen bleiben, Kisten unten leeren.', beschreibung: 'Drei Dorfbewohner, ein Zombie, keine Gewerkschaft.', herkunft: 'nachgebaut', quelle: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', erbauer: ['Lebkuchenlars', 'Unbekannt'] }),
  beispiel(3, 'farm', { name: 'Grillstation', typ: 'Schweinefarm', anleitung: 'Hebel ziehen.', beschreibung: 'Kommt gebraten raus.', nutzung: 'fragen', erbauer: ['Unbekannt'], raten: [{ item: 'cooked_porkchop', name: 'Gebratenes Schweinefleisch', menge: 700, gemessen: true }, { item: 'xp', name: 'Erfahrung (XP)', menge: null, gemessen: false }] }),
  beispiel(4, 'farm', { name: 'Blockwerk', typ: 'Eisenfarm', anleitung: 'Nichts.', beschreibung: 'Presst selbst.', erbauer: ['Lebkuchenlars'], raten: [{ item: 'iron_block', name: 'Eisenblock', menge: 120, gemessen: false }] }),
  beispiel(2, 'gebaeude', { name: 'Turm mit zu viel Dach', typ: 'Haus', beschreibung: 'Unten klein, oben Ambitionen.', nutzung: 'privat', erbauer: ['Lebkuchenlars'] }),
];
const bauwerke = { alle: async () => BAUWERKE, bild: async () => null };
const z = await starteZugang({
  bauwerke,
  basisUrl: 'http://localhost:8092', clientId: 'vorschau', clientSecret: 'vorschau', sitzungsSchluessel: 'v'.repeat(32),
  uploadSchluessel: 'vorschau-schluessel', paketDatei: join(ordner, 'paket.json'), zusatzDatei: join(ordner, 'zusatz.json'), port: 0, uploadPort: 0, adminUuid: ich.uuid,
  discord: async (url) => Response.json(url.endsWith('/users/@me') ? { id: DISCORD_ID } : { access_token: 'x' }),
});
const exporter = erzeugeExport({
  instanz: welt.ziel, archiv, sichtbarkeit: welt.sichtbarkeit, whitelist, sprache: join(import.meta.dirname, 'daten', 'sprache.json'), testmodus: true,
});
const lade = async () => sende(await exporter.paket(), { ziel: `http://127.0.0.1:${z.uploadPort}/paket`, schluessel: 'vorschau-schluessel' });
await lade();
setInterval(lade, 60_000);

const intern = `http://127.0.0.1:${z.port}`;
http.createServer(async (req, res) => {
  const koerper = [];
  for await (const teil of req) koerper.push(teil);
  let antwort;
  if (req.url === '/anmelden') {
    // anstelle von discord.com: denselben Rücksprung sofort selbst ausführen
    const start = await fetch(`${intern}/anmelden`, { redirect: 'manual' });
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    antwort = await fetch(`${intern}/anmelden/zurueck?code=vorschau&state=${state}`, { redirect: 'manual', headers: { Cookie: `__Host-state=${state}` } });
  } else {
    antwort = await fetch(intern + req.url, {
      method: req.method, redirect: 'manual', headers: { Cookie: req.headers.cookie ?? '' },
      ...(koerper.length ? { body: Buffer.concat(koerper) } : {}),
    });
  }
  const kopf = Object.fromEntries(antwort.headers);
  delete kopf['strict-transport-security'];
  const kekse = antwort.headers.getSetCookie();
  if (kekse.length) kopf['set-cookie'] = kekse;
  res.writeHead(antwort.status, kopf);
  res.end(Buffer.from(await antwort.arrayBuffer()));
}).listen(8092, '127.0.0.1', () => console.log('Vorschau mit Anmeldung: http://localhost:8092'));
