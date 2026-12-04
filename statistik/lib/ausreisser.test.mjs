import test from 'node:test';
import assert from 'node:assert/strict';
import { werteAus } from './auswertung.mjs';
import { AUSREISSER } from './ausreisser.mjs';
import { BESTENLISTEN } from './titel.mjs';
import { ausBerlin } from './zeit.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const namen = new Map([[A, 'Anna'], [B, 'Boris'], [C, 'Cleo']]);

function auswerten(werte, { sichtbar = () => true } = {}) {
  return werteAus({
    statistiken: new Map(Object.entries(werte)), namen, ereignisse: [], sichtbar, sprache: { de: {}, en: {} }, jetzt: ausBerlin('2026-12-10', 20),
  });
}
const von = (d, id) => d.ehrungen.filter((e) => e.id === id);
const tode = (a, b, c) => auswerten({ [A]: { 'custom:deaths': a }, [B]: { 'custom:deaths': b }, [C]: { 'custom:deaths': c } });

test('jede Bestenliste hat ein eigenes Abzeichen mit Spruch und Mindestabstand', () => {
  for (const d of BESTENLISTEN) {
    const a = AUSREISSER[d.id];
    assert.ok(a && a.ab > 0 && a.abzeichen.length > 3 && a.spruch.includes('{n}'), d.id);
  }
  assert.equal(new Set(Object.values(AUSREISSER).map((a) => a.abzeichen)).size, BESTENLISTEN.length);
});

test('Ausreißer: mindestens doppelt so viel wie Platz 2 UND genug Abstand', () => {
  const d = tode(60, 4, 3);
  const [a] = von(d, 'ausreisser');
  assert.deepEqual([a.uuid, a.liste, a.titel], [A, 'friedhof', 'Stammgast im Jenseits']);
  assert.equal(a.text, '60 Tode – der Respawn-Knopf ist schon ganz abgegriffen.');
  assert.deepEqual(d.bestenlisten.find((l) => l.id === 'friedhof').ausreisser, { uuid: A, titel: a.titel, text: a.text });
  assert.equal(von(tode(39, 20, 1), 'ausreisser').length, 0, 'nicht doppelt so viel');
  assert.equal(von(tode(40, 20, 1), 'ausreisser').length, 1, 'genau doppelt');
  assert.equal(von(tode(9, 1, 1), 'ausreisser').length, 0, 'kleine Zahlen: Abstand zu klein');
  assert.equal(von(tode(60, 60, 3), 'ausreisser').length, 0, 'Gleichstand');
});

test('Ausreißer: auch als Einzige mit Wert, aber nicht bei weniger als drei Spielern', () => {
  assert.equal(von(tode(30, 0, 0), 'ausreisser').length, 1);
  assert.equal(von(auswerten({ [A]: { 'custom:deaths': 60 }, [B]: { 'custom:deaths': 1 } }), 'ausreisser').length, 0);
});

test('„Was man so hört“ wiederholt die Liste nicht, wenn es dafür ein Abzeichen gibt', () => {
  const d = tode(60, 4, 3);
  assert.ok(!(d.sprueche[A] ?? []).some((s) => s.liste === 'friedhof'));
  assert.ok((tode(60, 40, 3).sprueche[A] ?? []).some((s) => s.liste === 'friedhof'));
});

test('Schnapszahlen: genau getroffen, auch ohne Platz 1, nur bei Anzahlen', () => {
  const d = tode(100, 69, 68);
  const s = von(d, 'schnaps');
  assert.deepEqual(s.map((e) => [e.uuid, e.liste, e.titel]), [[B, 'friedhof', '69. Nice.']]);
  assert.match(s[0].text, /69.*Pechvogel/);
  assert.equal(von(auswerten({ [A]: { 'custom:play_time': 420 }, [B]: {}, [C]: {} }), 'schnaps').length, 0);
});

test('Ausgeblendete bekommen kein Abzeichen und zählen nicht als Platz 2', () => {
  const d = auswerten(
    { [A]: { 'custom:deaths': 60 }, [B]: { 'custom:deaths': 69 }, [C]: { 'custom:deaths': 3 }, '44444444-4444-4444-8444-444444444444': {} },
    { sichtbar: (u) => u !== B },
  );
  assert.deepEqual(von(d, 'ausreisser').map((e) => e.uuid), [A]);
  assert.equal(von(d, 'schnaps').length, 0);
  assert.ok(!JSON.stringify(d).includes('Boris'));
});

test('der Abzeichen-Kasten nutzt keine Klasse der Kopfzeile (sonst erbt er die Logo-Stile)', async () => {
  const { readFileSync } = await import('node:fs');
  const lies = (f) => readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8');
  const klasse = lies('app.js').match(/<p class="([a-z-]+)"><b>★/)[1];
  assert.ok(!new RegExp(`class="${klasse}"`).test(lies('index.html')), klasse);
  assert.ok(lies('stil.css').includes(`.${klasse} {`), klasse);
});
