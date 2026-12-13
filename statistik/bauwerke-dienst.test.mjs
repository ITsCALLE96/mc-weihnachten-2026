import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { starteZugang } from './zugang.mjs';

const ID = '111111111111111111';
const B = { id: 1, art: 'farm', name: 'Eisen', typ: 'Eisenfarm', x: 1, y: 64, z: 2, dimension: 'oberwelt', erbauer: ['Anna'], bilder: [7] };

test('Bauwerke und Karte nur nach Anmeldung; Marker, gepackte Kacheln, kein Ausbruch aus dem Ordner', async (t) => {
  const ordner = mkdtempSync(join(tmpdir(), 'mc-karte-'));
  const karte = join(ordner, 'karte');
  mkdirSync(join(karte, 'maps', 'oberwelt', 'tiles'), { recursive: true });
  writeFileSync(join(karte, 'index.html'), 'KARTE');
  writeFileSync(join(karte, 'maps', 'oberwelt', 'tiles', 'a.prbm.gz'), gzipSync('KACHEL'));
  writeFileSync(join(ordner, 'geheim.txt'), 'GEHEIM');
  const z = await starteZugang({
    basisUrl: 'https://stats.example.ts.net', clientId: 'c', clientSecret: 'x', sitzungsSchluessel: 's'.repeat(32), uploadSchluessel: 'hochladen-geheim',
    paketDatei: join(ordner, 'paket.json'), zusatzDatei: join(ordner, 'zusatz.json'), port: 0, uploadPort: 0, karte,
    bauwerke: { alle: async () => [B], bild: async (id) => (id === 7 ? { typ: 'image/png', inhalt: Buffer.from('PNG') } : null) },
    discord: async (url) => Response.json(url.endsWith('/users/@me') ? { id: ID } : { access_token: 't' }),
  });
  t.after(async () => { await z.schliesse(); rmSync(ordner, { recursive: true, force: true }); });
  writeFileSync(join(ordner, 'zusatz.json'), JSON.stringify({ discord: [ID] }));
  await fetch(`http://127.0.0.1:${z.uploadPort}/paket`, {
    method: 'PUT', headers: { Authorization: 'Bearer hochladen-geheim' },
    body: JSON.stringify({ version: 1, erstellt: new Date().toISOString(), season: { server: {}, spieler: [] }, koepfe: {}, zugang: [] }),
  });
  const seite = `http://127.0.0.1:${z.port}`;
  const start = await fetch(`${seite}/anmelden`, { redirect: 'manual' });
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const zurueck = await fetch(`${seite}/anmelden/zurueck?code=a&state=${state}`, { redirect: 'manual', headers: { Cookie: `__Host-state=${state}` } });
  const Cookie = zurueck.headers.getSetCookie().find((c) => c.startsWith('__Host-sitzung=')).split(';')[0];
  const hol = (p) => fetch(seite + p, { redirect: 'manual', headers: { Cookie } });

  for (const p of ['/api/bauwerke', '/api/bauwerke/bild/7', '/karte/', '/karte/maps/oberwelt/live/markers.json']) {
    assert.equal((await fetch(seite + p)).status, 401, p);
  }
  assert.equal((await (await hol('/api/bauwerke')).json()).karte, true);
  assert.equal((await hol('/api/bauwerke/bild/7')).headers.get('content-type'), 'image/png');
  assert.equal((await hol('/api/bauwerke/bild/8')).status, 404);
  const index = await hol('/karte/');
  assert.equal(await index.text(), 'KARTE');
  assert.match(index.headers.get('content-security-policy'), /worker-src/);
  const marker = await (await hol('/karte/maps/oberwelt/live/markers.json')).json();
  assert.equal(marker.farmen.markers.b1.label, 'Eisen');
  assert.equal(await (await hol('/karte/maps/oberwelt/tiles/a.prbm')).text(), 'KACHEL');
  assert.equal((await hol('/karte/maps/oberwelt/tiles/fehlt.prbm')).status, 204);
  for (const p of ['/karte/..%2fgeheim.txt', '/karte/%2e%2e%2fgeheim.txt', '/karte/..%5cgeheim.txt']) {
    assert.ok(!(await (await hol(p)).text()).includes('GEHEIM'), p);
  }
});
