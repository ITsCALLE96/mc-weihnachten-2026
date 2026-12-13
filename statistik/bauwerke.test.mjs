import test from 'node:test';
import assert from 'node:assert/strict';
import { bauwerkeQuelle, marker } from './lib/bauwerke.mjs';
import { seiteHtml, kartenLink } from './web/bauwerke.js';

const B = {
  id: 1, art: 'farm', name: '<img src=x onerror=alert(1)>', typ: 'Eisenfarm', x: 10, y: 64, z: -5, dimension: 'oberwelt', nutzung: 'frei',
  beschreibung: '"böse"', rate: '300/h', anleitung: 'AFK', herkunft: 'nachgebaut', quelle: 'javascript:alert(1)', erbauer: ['Anna'], bilder: [7], discord: 'https://discord.com/channels/1/2',
};

test('Marker nur in ihrer Dimension, Eingaben entschärft', () => {
  const m = marker([B, { ...B, id: 2, art: 'gebaeude', dimension: 'nether' }], 'oberwelt');
  assert.deepEqual(Object.keys(m.farmen.markers), ['b1']);
  assert.deepEqual(m.gebaeude.markers, {});
  assert.ok(!m.farmen.markers.b1.detail.includes('<img'));
});

test('Seite entschärft Eingaben, fremde Links fallen weg, Filter wirkt', () => {
  const html = seiteHtml({ bauwerke: [B], karte: true });
  assert.ok(!html.includes('<img src=x') && !html.includes('javascript:'));
  assert.ok(html.includes(kartenLink(B)));
  assert.match(seiteHtml({ bauwerke: [B], karte: false }, 'gebaeude'), /Noch nichts da/);
});

test('Quelle: höchstens ein Abruf je Minute, alter Stand bleibt bei Fehlern, nur gelistete Bilder', async () => {
  let zeit = 0;
  let kaputt = false;
  const rufe = [];
  const hole = async (url) => {
    rufe.push(url);
    if (kaputt) return new Response('', { status: 500 });
    if (url.endsWith('/bild/7')) return new Response('PNG', { headers: { 'content-type': 'image/png' } });
    return Response.json({ bauwerke: [B] });
  };
  const q = bauwerkeQuelle({ url: 'https://bot/hooks/minecraft/bauwerke', schluessel: 'k', hole, jetzt: () => zeit });
  assert.equal((await q.alle()).length, 1);
  await q.alle();
  assert.equal(rufe.length, 1);
  zeit = 61_000;
  kaputt = true;
  assert.equal((await q.alle()).length, 1);
  kaputt = false;
  assert.equal(await q.bild(8), null);
  assert.equal((await q.bild(7)).inhalt.toString(), 'PNG');
  await q.bild(7);
  assert.equal(rufe.filter((u) => u.endsWith('/bild/7')).length, 1);
  assert.deepEqual(await bauwerkeQuelle({}).alle(), []);
});

test('Wegpunkt-Zeile und Material auf der Karte', () => {
  const html = seiteHtml({ bauwerke: [{ ...B, name: 'Eisen: satt', material: '<12 Trichter>' }], karte: false });
  assert.ok(html.includes('xaero-waypoint:Eisen satt:E:10:64:-5:6:false:0:Internal-overworld-waypoints'));
  assert.ok(html.includes('&lt;12 Trichter&gt;'));
});

test('Rate: offen oder vom Server gemessen', () => {
  assert.match(seiteHtml({ bauwerke: [{ ...B, rate: null }], karte: false }), /Rate wird gemessen/);
  assert.match(seiteHtml({ bauwerke: [{ ...B, rate_gemessen: true }], karte: false }), /300\/h \(vom Server gemessen\)/);
});

test('Marker-Spitze sitzt auf dem Bauwerk, in jeder Zoomstufe', () => {
  // BlueMaps poi.svg: 50×50, Spitze bei 25/45. Ohne Anker liegt die linke obere Ecke auf dem Punkt.
  const m = marker([B], 'oberwelt').farmen.markers.b1;
  assert.deepEqual(m.anchor, { x: 25, y: 45 });
});

test('jeder Marker hat eine Klassenliste, sonst zeigt die Karte ihn nicht', () => {
  const alle = Object.values(marker([{ id: 1, art: 'farm', dimension: 'oberwelt', name: 'x', typ: 'y', x: 1, y: 2, z: 3 }], 'oberwelt')).flatMap((g) => Object.values(g.markers));
  assert.deepEqual(alle.map((m) => m.classes), [[]]);
});
