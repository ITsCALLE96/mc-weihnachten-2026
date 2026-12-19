import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { starteZugang } from './zugang.mjs';

const ANNA = '111111111111111111';
const ZUSATZ = '333333333333333333';
const FREMD = '999999999999999999';
const U = '11111111-1111-4111-8111-111111111111';
const paket = (extra = {}) => ({
  version: 1, erstellt: new Date().toISOString(),
  season: { server: { name: 'C96 SMP', ansicht: 'season' }, spieler: [{ uuid: U, name: 'Anna' }] }, allzeit: null,
  koepfe: { [U]: Buffer.from('PNGDATEN').toString('base64') }, zugang: [{ discord: ANNA, uuid: U }], ...extra,
});

async function aufbau(t, opt = {}) {
  const ordner = mkdtempSync(join(tmpdir(), 'mc-zugang-'));
  const zusatz = join(ordner, 'zusatz.json');
  writeFileSync(zusatz, JSON.stringify({ discord: [ZUSATZ] }));
  const aufrufe = [];
  let wer = ANNA;
  const discord = async (url, init = {}) => {
    aufrufe.push({ url, body: String(init.body ?? '') });
    if (url.endsWith('/oauth2/token')) return Response.json({ access_token: 'zugriff' });
    if (url.endsWith('/users/@me')) return Response.json({ id: wer, username: 'x' });
    return new Response('', { status: 200 });
  };
  const z = await starteZugang({
    basisUrl: 'https://stats.example.ts.net', clientId: 'cid', clientSecret: 'geheim', sitzungsSchluessel: 's'.repeat(32),
    uploadSchluessel: 'hochladen-geheim', paketDatei: join(ordner, 'paket.json'), zusatzDatei: zusatz, port: 0, uploadPort: 0, discord, ...opt,
  });
  t.after(async () => { await z.schliesse(); rmSync(ordner, { recursive: true, force: true }); });
  const seite = `http://127.0.0.1:${z.port}`;
  const hol = (pfad, { cookie, ...init } = {}) => fetch(seite + pfad, { redirect: 'manual', ...init, headers: { ...(cookie ? { Cookie: cookie } : {}), ...init.headers } });
  const lade = (p, kopf = { Authorization: 'Bearer hochladen-geheim' }) => fetch(`http://127.0.0.1:${z.uploadPort}/paket`, { method: 'PUT', headers: kopf, body: typeof p === 'string' ? p : JSON.stringify(p) });
  const kekse = (antwort) => antwort.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  async function anmelden(id = ANNA) {
    wer = id;
    const start = await hol('/anmelden');
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    const zurueck = await hol(`/anmelden/zurueck?code=abc&state=${state}`, { cookie: kekse(start) });
    const sitzung = zurueck.headers.getSetCookie().find((c) => c.startsWith('__Host-sitzung=') && !c.startsWith('__Host-sitzung=;'));
    return { antwort: zurueck, cookie: sitzung?.split(';')[0], voll: sitzung };
  }
  return { z, hol, lade, anmelden, kekse, ordner, aufrufe };
}

test('ohne Anmeldung gibt es keine Daten, Köpfe oder Skripte', async (t) => {
  const { hol, lade } = await aufbau(t);
  await lade(paket());
  for (const p of ['/api/daten', '/api/ich', `/api/kopf/${U}.png`, '/api/live']) assert.equal((await hol(p)).status, 401, p);
  const start = await hol('/');
  const text = await start.text();
  assert.equal(start.status, 200);
  assert.match(text, /Mit Discord anmelden/);
  assert.ok(!text.includes('Anna'));
  for (const p of ['/app.js', '/index.html', '/paket.json', '/../zugang.mjs']) assert.notEqual((await hol(p)).status, 200, p);
  assert.equal((await hol('/stil.css')).status, 200);
  assert.equal((await hol('/api/gesund')).status, 200);
});

test('Anmeldung: nur identify, Whitelist-Mitglied bekommt Sitzung und Daten', async (t) => {
  const { hol, lade, anmelden, aufrufe } = await aufbau(t);
  await lade(paket());
  const start = new URL((await hol('/anmelden')).headers.get('location'));
  assert.equal(start.origin + start.pathname, 'https://discord.com/oauth2/authorize');
  assert.equal(start.searchParams.get('scope'), 'identify');
  assert.equal(start.searchParams.get('redirect_uri'), 'https://stats.example.ts.net/anmelden/zurueck');
  const { antwort, cookie, voll } = await anmelden();
  assert.equal(antwort.status, 303);
  assert.match(voll, /HttpOnly/);
  assert.match(voll, /Secure/);
  assert.match(voll, /SameSite=Lax/);
  assert.ok(aufrufe.some((a) => a.url.endsWith('/oauth2/token/revoke')), 'Token wird zurückgegeben');
  const d = await (await hol('/api/daten?ansicht=allzeit', { cookie })).json();
  assert.equal(d.spieler[0].name, 'Anna');
  assert.deepEqual(await (await hol('/api/ich', { cookie })).json(), { uuid: U });
  assert.equal((await hol(`/api/kopf/${U}.png`, { cookie })).status, 200);
  assert.equal((await hol('/app.js', { cookie })).status, 200);
  const alles = JSON.stringify(d) + (await (await hol('/', { cookie })).text());
  assert.ok(!alles.includes(ANNA), 'Discord-IDs werden nie ausgeliefert');
});

test('Fremde, falscher state und gefälschte Sitzung kommen nicht rein; Zusatzliste schon', async (t) => {
  const { hol, lade, anmelden, kekse } = await aufbau(t);
  await lade(paket());
  const fremd = await anmelden(FREMD);
  assert.equal(fremd.antwort.status, 403);
  assert.match(await fremd.antwort.text(), /Gästeliste/);
  assert.equal(fremd.cookie, undefined);
  const start = await hol('/anmelden');
  assert.equal((await hol('/anmelden/zurueck?code=abc&state=falsch', { cookie: kekse(start) })).status, 400);
  const { cookie } = await anmelden(ZUSATZ);
  assert.ok(cookie);
  const [name, wert] = cookie.split('=');
  const [last, sig] = wert.split('.');
  const gefaelscht = Buffer.from(JSON.stringify({ d: ANNA, bis: Date.now() + 1e6 })).toString('base64url');
  assert.equal((await hol('/api/daten', { cookie: `${name}=${gefaelscht}.${sig}` })).status, 401);
  assert.equal((await hol('/api/daten', { cookie: `${name}=${last}.x` })).status, 401);
});

test('Wer von der Whitelist fällt, verliert beim nächsten Paket den Zugang; Abmelden und Ablauf', async (t) => {
  let jetzt = Date.now();
  const { hol, lade, anmelden } = await aufbau(t, { jetzt: () => jetzt });
  await lade(paket());
  const { cookie } = await anmelden();
  assert.equal((await hol('/api/daten', { cookie })).status, 200);
  await lade(paket({ zugang: [] }));
  assert.equal((await hol('/api/daten', { cookie })).status, 401);
  await lade(paket());
  const aus = await hol('/abmelden', { method: 'POST', cookie });
  assert.match(aus.headers.getSetCookie().join(), /__Host-sitzung=;.*Max-Age=0/);
  jetzt += 8 * 24 * 3600 * 1000;
  await lade(paket({ erstellt: new Date(jetzt).toISOString() }));
  assert.equal((await hol('/api/daten', { cookie })).status, 401);
});

test('veraltetes Paket sperrt, damit entzogene Zugänge nicht ewig gelten', async (t) => {
  const { hol, lade, anmelden } = await aufbau(t);
  await lade(paket({ erstellt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString() }));
  assert.notEqual((await anmelden()).antwort.status, 303);
});

test('Empfang: nur mit Schlüssel und gültigem Paket, Stand übersteht einen Neustart', async (t) => {
  const { z, lade, ordner, hol } = await aufbau(t);
  assert.equal((await lade(paket(), {})).status, 401);
  assert.equal((await lade(paket(), { Authorization: 'Bearer falsch' })).status, 401);
  assert.equal((await lade('{kaputt')).status, 400);
  assert.equal((await lade({ version: 2 })).status, 400);
  assert.equal((await lade(paket())).status, 204);
  assert.equal(JSON.parse(readFileSync(join(ordner, 'paket.json'), 'utf8')).version, 1);
  // der öffentliche Port nimmt nichts an
  assert.notEqual((await hol('/paket', { method: 'PUT', headers: { Authorization: 'Bearer hochladen-geheim' }, body: '{}' })).status, 204);
  assert.ok(z.uploadPort !== z.port);
});

test('Empfang nur von der erlaubten Adresse', async (t) => {
  const { lade } = await aufbau(t, { erlaubteIp: '10.9.9.9' });
  assert.equal((await lade(paket())).status, 403);
});

test('Besucherzählung: nur die Verwaltung sieht sie, ohne IPs und Discord-IDs', async (t) => {
  const BEA = '222222222222222222';
  const V = '22222222-2222-4222-8222-222222222222';
  const p = () => paket({
    season: { server: {}, spieler: [{ uuid: U, name: 'Anna' }, { uuid: V, name: 'Bea' }] },
    zugang: [{ discord: ANNA, uuid: U }, { discord: BEA, uuid: V }],
  });
  const { hol, lade, anmelden, ordner } = await aufbau(t, { adminUuid: U });
  await lade(p());
  const bea = (await anmelden(BEA)).cookie;
  await hol('/', { cookie: bea });
  await hol('/api/daten', { cookie: bea }); // das minütliche Nachladen zählt nicht
  assert.equal((await hol('/api/besuche', { cookie: bea })).status, 404);
  assert.deepEqual(await (await hol('/api/ich', { cookie: bea })).json(), { uuid: V });
  assert.equal((await hol('/api/besuche')).status, 401);

  const anna = (await anmelden(ANNA)).cookie;
  await hol('/', { cookie: anna });
  assert.deepEqual(await (await hol('/api/ich', { cookie: anna })).json(), { uuid: U, admin: true });
  const antwort = await hol('/api/besuche', { cookie: anna });
  assert.equal(antwort.status, 200);
  const b = await antwort.json();
  assert.deepEqual(b.personen.map((x) => [x.name, x.anmeldungen, x.aufrufe]).sort(), [['Anna', 1, 1], ['Bea', 1, 1]]);

  const gespeichert = readFileSync(join(ordner, 'besuche.json'), 'utf8');
  for (const verboten of [ANNA, BEA, '127.0.0.1', 'Bea', 'node']) assert.ok(!gespeichert.includes(verboten), verboten);
});

test('Besucherzählung: kaputte Datei stört weder Anmeldung noch Seite', async (t) => {
  const { hol, lade, anmelden, ordner } = await aufbau(t, { adminUuid: U });
  writeFileSync(join(ordner, 'besuche.json'), '{kaputt');
  await lade(paket());
  const { antwort, cookie } = await anmelden();
  assert.equal(antwort.status, 303);
  assert.equal((await hol('/', { cookie })).status, 200);
  assert.equal((await (await hol('/api/besuche', { cookie })).json()).personen[0].name, 'Anna');
});

test('ohne eingetragene Verwaltung gibt es die Auswertung für niemanden', async (t) => {
  const { hol, lade, anmelden } = await aufbau(t);
  await lade(paket());
  const { cookie } = await anmelden();
  assert.equal((await hol('/api/besuche', { cookie })).status, 404);
});

const BEA = '222222222222222222';
const V = '22222222-2222-4222-8222-222222222222';
const mitVerlauf = () => {
  const stand = { server: {}, spieler: [{ uuid: U, name: 'Anna' }, { uuid: V, name: 'Bea' }], verlauf: { tage: ['2026-11-29'] } };
  return paket({ season: stand, allzeit: stand, zugang: [{ discord: ANNA, uuid: U }, { discord: BEA, uuid: V }] });
};
const daten = async (hol, cookie) => [await (await hol('/api/daten', { cookie })).json(), await (await hol('/api/daten?ansicht=allzeit', { cookie })).json()];

test('Verlauf: solange nicht freigeschaltet bekommt ihn nur die Verwaltung, als Vorschau markiert', async (t) => {
  const { hol, lade, anmelden } = await aufbau(t, { adminUuid: U });
  await lade(mitVerlauf());
  for (const d of await daten(hol, (await anmelden(BEA)).cookie)) {
    assert.equal(d.verlauf, undefined);
    assert.equal(d.spieler.length, 2);
  }
  for (const d of await daten(hol, (await anmelden(ANNA)).cookie)) assert.deepEqual(d.verlauf, { tage: ['2026-11-29'], vorschau: true });
});

test('Verlauf: ohne eingetragene Verwaltung bekommt ihn niemand', async (t) => {
  const { hol, lade, anmelden } = await aufbau(t);
  await lade(mitVerlauf());
  for (const d of await daten(hol, (await anmelden(ANNA)).cookie)) assert.equal(d.verlauf, undefined);
});

test('Verlauf: mit dem Schalter sehen ihn alle Angemeldeten', async (t) => {
  const { hol, lade, anmelden } = await aufbau(t, { adminUuid: U, verlaufOeffentlich: true });
  await lade(mitVerlauf());
  for (const d of await daten(hol, (await anmelden(BEA)).cookie)) assert.deepEqual(d.verlauf, { tage: ['2026-11-29'] });
  assert.equal((await hol('/api/daten')).status, 401);
});

const mitTeams = () => {
  const stand = { server: {}, spieler: [{ uuid: U, name: 'Anna' }, { uuid: V, name: 'Bea' }], verlauf: { tage: [] }, teams: { liste: [] } };
  return paket({ season: stand, allzeit: stand, zugang: [{ discord: ANNA, uuid: U }, { discord: BEA, uuid: V }] });
};

test('Teams: eigener Schalter, bis dahin nur für die Verwaltung', async (t) => {
  const { hol, lade, anmelden } = await aufbau(t, { adminUuid: U, verlaufOeffentlich: true });
  await lade(mitTeams());
  for (const d of await daten(hol, (await anmelden(BEA)).cookie)) assert.deepEqual([d.teams, d.verlauf], [undefined, { tage: [] }]);
  for (const d of await daten(hol, (await anmelden(ANNA)).cookie)) assert.deepEqual(d.teams, { liste: [], vorschau: true });
});

test('Teams: mit dem Schalter für alle, der Verlauf bleibt dabei verborgen', async (t) => {
  const { hol, lade, anmelden } = await aufbau(t, { adminUuid: U, teamsOeffentlich: true });
  await lade(mitTeams());
  for (const d of await daten(hol, (await anmelden(BEA)).cookie)) assert.deepEqual([d.teams, d.verlauf], [{ liste: [] }, undefined]);
});

test('Admin-Bereich: nur das Admin-Konto bekommt die Daten, in den normalen Daten stehen sie nie', async (t) => {
  const { hol, lade, anmelden } = await aufbau(t, { adminUuid: U, verlaufOeffentlich: true, teamsOeffentlich: true });
  await lade({ ...mitTeams(), admin: { geheim: 'NUR-ADMIN' } });
  const bea = (await anmelden(BEA)).cookie;
  assert.equal((await hol('/api/admin', { cookie: bea })).status, 404);
  assert.equal((await hol('/api/admin')).status, 401);
  const anna = (await anmelden(ANNA)).cookie;
  assert.deepEqual(await (await hol('/api/admin', { cookie: anna })).json(), { geheim: 'NUR-ADMIN' });
  for (const cookie of [anna, bea]) {
    for (const pfad of ['/api/daten', '/api/daten?ansicht=allzeit', '/api/ich', '/']) assert.ok(!(await (await hol(pfad, { cookie })).text()).includes('NUR-ADMIN'), pfad);
  }
});

test('Admin-Bereich: ohne eingetragene Verwaltung für niemanden, ohne Daten im Paket 404', async (t) => {
  const ohne = await aufbau(t);
  await ohne.lade({ ...paket(), admin: { x: 1 } });
  assert.equal((await ohne.hol('/api/admin', { cookie: (await ohne.anmelden()).cookie })).status, 404);
  const leer = await aufbau(t, { adminUuid: U });
  await leer.lade(paket());
  assert.equal((await leer.hol('/api/admin', { cookie: (await leer.anmelden()).cookie })).status, 404);
});

test('Datenschutz-Seite geht ohne Anmeldung, die Anmeldeseite verlinkt sie', async (t) => {
  const { hol } = await aufbau(t);
  for (const pfad of ['/datenschutz', '/datenschutz.html']) {
    const a = await hol(pfad);
    assert.equal(a.status, 200, pfad);
    assert.match(a.headers.get('content-type'), /text\/html/);
    assert.match(await a.text(), /Was der Server speichert/);
  }
  assert.match(await (await hol('/')).text(), /href="\/datenschutz"/);
});

test('Achievements: jeder sieht nur die eigenen Daten, mit Schalter oder als Verwaltung alle, ohne Anmeldung nichts', async (t) => {
  const V2 = '22222222-2222-4222-8222-222222222222';
  const achievements = { aufgaben: [{ id: 'story/root', kat: 'Minecraft', titel: 'Minecraft', beschr: '' }], spieler: { [U]: { erledigt: ['story/root'], teil: {} }, [V2]: { erledigt: [], teil: {} } } };
  const p = paket({ achievements, zugang: [{ discord: ANNA, uuid: U }, { discord: ZUSATZ, uuid: V2 }] });
  const eng = await aufbau(t);
  await eng.lade(p);
  assert.equal((await eng.hol('/api/achievements')).status, 401);
  const a = await (await eng.hol('/api/achievements', { cookie: (await eng.anmelden(ANNA)).cookie })).json();
  assert.deepEqual(Object.keys(a.spieler), [U]);
  assert.equal(a.alle, false);
  const offen = await aufbau(t, { achievementsAlle: true });
  await offen.lade(p);
  assert.equal(Object.keys((await (await offen.hol('/api/achievements', { cookie: (await offen.anmelden(ANNA)).cookie })).json()).spieler).length, 2);
  const admin = await aufbau(t, { adminUuid: U });
  await admin.lade(p);
  assert.equal(Object.keys((await (await admin.hol('/api/achievements', { cookie: (await admin.anmelden(ANNA)).cookie })).json()).spieler).length, 2);
  const ohne = await aufbau(t);
  await ohne.lade(paket());
  assert.equal((await ohne.hol('/api/achievements', { cookie: (await ohne.anmelden(ANNA)).cookie })).status, 404);
});
