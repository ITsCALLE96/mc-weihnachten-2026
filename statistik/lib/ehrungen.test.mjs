import test from 'node:test';
import assert from 'node:assert/strict';
import { werteAus } from './auswertung.mjs';
import { ausBerlin } from './zeit.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const namen = new Map([[A, 'Anna'], [B, 'Boris'], [C, 'Cleo']]);
const jetzt = ausBerlin('2026-12-10', 20);

function auswerten(werte, { ereignisse = [], sichtbar = () => true, vorher = null } = {}) {
  return werteAus({
    statistiken: new Map(Object.entries(werte)), namen, ereignisse, sichtbar, sprache: { de: { 'entity.minecraft.warden': 'Wärter' }, en: {} }, jetzt, vorher,
  });
}
const liste = (d, id) => d.bestenlisten.find((b) => b.id === id);
const ehrung = (d, id) => d.ehrungen.filter((e) => e.id === id);

test('neue Titel zählen die richtigen Werte und tragen ihren Spruch', () => {
  const d = auswerten({
    [A]: {
      'killed_by:creeper': 3, 'custom:talked_to_villager': 50, 'custom:traded_with_villager': 5, 'custom:interact_with_crafting_table': 7,
      'custom:interact_with_furnace': 2, 'custom:interact_with_smoker': 1, 'custom:interact_with_blast_furnace': 4, 'broken:iron_pickaxe': 2, 'broken:shears': 1,
      'dropped:dirt': 9, 'dropped:stone': 1, 'custom:sneak_time': 4000, 'custom:boat_one_cm': 500, 'custom:time_since_rest': 99000, 'custom:leave_game': 6,
    },
    [B]: { 'custom:talked_to_villager': 3, 'custom:traded_with_villager': 40 },
  });
  // Dorftratsch zählt geöffnete Handelsfenster (auch B mit 3)
  assert.deepEqual(liste(d, 'dorftratsch').eintraege.map((e) => e.wert), [50, 3]);
  const erwartet = { creeper: 3, werkbank: 7, heizer: 7, material: 3, streusalz: 10, leisetreter: 4000, kapitaen: 500, wachkoma: 99000, wackelkontakt: 6 };
  for (const [id, wert] of Object.entries(erwartet)) {
    const l = liste(d, id);
    assert.ok(l, id);
    assert.deepEqual(l.eintraege, [{ uuid: A, wert }], id);
    assert.equal(l.gruppe, 'spass', id);
    assert.ok(l.spruch.length > 10, id);
  }
});

test('Lava- und Sturztode kommen aus den Todesursachen im Log, ohne die Eingabe zu verändern', () => {
  const tod = (name, schluessel, min) => ({ uuid: name === 'Anna' ? A : B, zeit: ausBerlin('2026-12-10', 18, min), typ: 'tod', name, schluessel, args: [name], text: `${name} tot` });
  const werte = { [A]: { 'custom:deaths': 3 }, [B]: { 'custom:deaths': 1 } };
  const d = auswerten(werte, { ereignisse: [tod('Anna', 'death.attack.lava', 1), tod('Anna', 'death.attack.fall', 2), tod('Anna', 'death.fell.accident.ladder', 3), tod('Boris', 'death.attack.lava.player', 4), tod('Boris', 'death.attack.drown', 5)] });
  assert.deepEqual(liste(d, 'lava').eintraege.map((e) => e.wert), [1, 1]);
  assert.deepEqual(liste(d, 'schwerkraft').eintraege, [{ uuid: A, wert: 2 }]);
  assert.deepEqual(werte[A], { 'custom:deaths': 3 });
});

test('Einzelstück: nur ab drei Spielern, höchstens drei je Person, mit deutschem Namen', () => {
  const werte = { [A]: { 'killed:warden': 1, 'mined:a': 1, 'mined:b': 1, 'mined:c': 1, 'custom:jump': 5 }, [B]: { 'custom:jump': 5 }, [C]: { 'custom:jump': 5 } };
  const e = ehrung(auswerten(werte), 'einzelstueck');
  assert.equal(e.length, 3);
  assert.ok(e.every((x) => x.uuid === A));
  assert.match(e[0].text, /Wärter/);
  assert.equal(ehrung(auswerten({ [A]: { 'killed:warden': 1 }, [B]: {} }), 'einzelstueck').length, 0);
});

test('Fotofinish, Dauer-Silber und Allrounder', () => {
  const w = (n) => ({ 'custom:jump': n, 'custom:deaths': n, 'custom:mob_kills': n, 'custom:fish_caught': n });
  const d = auswerten({ [A]: { ...w(100), 'custom:jump': 1012 }, [B]: { ...w(90), 'custom:jump': 1000 }, [C]: w(10) });
  const foto = ehrung(d, 'fotofinish')[0];
  assert.equal(foto.uuid, A);
  assert.match(foto.text, /12/);
  assert.match(foto.text, /Boris/);
  assert.equal(ehrung(d, 'silber')[0].uuid, B);
  assert.match(ehrung(d, 'silber')[0].text, /In 4 Listen auf Platz 2/);
  assert.ok(ehrung(d, 'allrounder')[0]);
});

test('Held der Woche aus dem Zuwachs gegenüber dem Schnappschuss', () => {
  const d = auswerten({ [A]: { 'mined:stone': 5000 }, [B]: { 'mined:stone': 4000 } },
    { vorher: { datum: '2026-12-03', statistiken: new Map([[A, { 'mined:stone': 4900 }], [B, { 'mined:stone': 1000 }]]) } });
  const h = ehrung(d, 'held');
  assert.equal(h.length, 1);
  assert.equal(h[0].uuid, B);
  assert.match(h[0].text, /3\.000/);
  assert.equal(ehrung(auswerten({ [A]: { 'mined:stone': 5 } }), 'held').length, 0);
});

test('Ausgeblendete kommen in keiner Ehrung vor', () => {
  const d = auswerten(
    { [A]: { 'custom:jump': 100 }, [B]: { 'custom:jump': 99, 'killed:warden': 1 }, [C]: { 'custom:jump': 5 } },
    { sichtbar: (u) => u !== B, vorher: { datum: '2026-12-03', statistiken: new Map() } },
  );
  const text = JSON.stringify(d);
  assert.ok(!text.includes('Boris') && !text.includes(B));
});
