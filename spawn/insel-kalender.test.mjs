import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kalender } from './insel-kalender.mjs';

const k = JSON.parse(readFileSync(new URL('./standort-smp-spark.json', import.meta.url)));
const { funktionen: f } = kalender(k.kalender);

test('Winterkalender: 24 Türchen mit Zahl und Klickfeld, alles Entities mit Tag insel_kalender', () => {
  assert.equal(new Set(k.kalender.reihenfolge).size, 24);
  const an = f['kalender/an2'];
  for (let n = 1; n <= 24; n++) { assert.ok(an.includes(`"insel_kal_n_${n}"`)); assert.ok(an.includes(`"insel_kal_${n}"]`)); }
  assert.ok(an.split('\n').filter((z) => z.startsWith('summon')).every((z) => z.includes('"insel_kalender"')));
  assert.match(an, /^kill @e\[tag=insel_kalender\]$/m);
  assert.match(f['kalender/aus2'], /^kill @e\[tag=insel_kalender\]$/m);
  assert.match(f.kalender_an, /^forceload add /m);
});

test('Türchen: erst ab Tag X, je Spieler einmal (auch nachträglich), Belohnung per give', () => {
  const t = f['kalender/tuer_5'];
  assert.match(t, /^execute unless score #tag insel_kalender matches 5\.\. run return run tellraw/m);
  assert.match(t, /^execute if entity @s\[tag=insel_kal_hat_5\] run return run tellraw/m);
  assert.match(t, /^tag @s add insel_kal_hat_5$/m);
  assert.match(t, /^give @s minecraft:/m);
  assert.match(f['kalender/klick'], /^execute if entity @s\[tag=insel_kal_5\] on target at @s run function insel:kalender\/tuer_5$/m);
});

test('Tag: täglich +1 bis 24, Test-Befehl setzt direkt, Zahlen werden eingefärbt', () => {
  assert.match(f['kalender/naechster_tag'], /matches 25\.\. run scoreboard players set #tag insel_kalender 24/);
  assert.match(f['kalender/tag'], /^\$scoreboard players set #tag insel_kalender \$\(tag\)$/m);
  assert.match(f['kalender/anzeigen'], /matches 24\.\. run data merge entity @e\[type=text_display,tag=insel_kal_n_24,limit=1\]/);
  assert.match(f['kalender/tick'], /if data entity @s interaction run function insel:kalender\/klick/);
});

test('Tageswechsel durch serverwahl: Ankündigung nur bei neuem Tag, Merker #zuletzt', () => {
  assert.match(f['kalender/tick'], /unless score #tag insel_kalender = #zuletzt insel_kalender run function insel:kalender\/neuer_tag/);
  assert.match(f['kalender/neuer_tag'], /if score #tag insel_kalender > #zuletzt insel_kalender if score #tag insel_kalender matches 1\.\.24 run tellraw @a/);
  assert.match(f['kalender/load'], /#zuletzt insel_kalender = #tag insel_kalender/);
});

test('Belohnungen mit Gebrauchshinweis in der Lore (Übersetzungsschlüssel, deutscher fallback, grau kursiv)', () => {
  assert.ok(f['kalender/tuer_4'].includes('color:"aqua"},{translate:"item.weihnachten.kalender.hinweis.kopf",fallback:"Aufsetzen: in den Helm-Platz ziehen",color:"gray",italic:true}'));
  assert.ok(f['kalender/tuer_3'].includes('hinweis.deko2'));
  assert.ok(f['kalender/tuer_24'].includes('hinweis.andenken'));
  for (let n = 1; n <= 24; n++) assert.match(f[`kalender/tuer_${n}`], /kalender\.hinweis\./, `Türchen ${n}`);
});

test('Lebkuchen sättigt wie Brot (Pascal 03.11.): 5 Hunger, Sättigung 6', () => {
  assert.match(f['kalender/tuer_1'], /^give @s minecraft:cookie\[minecraft:item_model="weihnachten:lebkuchen".*minecraft:food=\{nutrition:5,saturation:6\.0f\}\] 64$/m);
});

test('Steigerung 28.10.: Zugaben je Woche, Essen je 64 mit stärkerer Wirkung, Frierschutz, Geschenk auspackbar', () => {
  const gives = (n) => f[`kalender/tuer_${n}`].split('\n').filter((z) => z.startsWith('give '));
  assert.match(gives(3)[1], /^give @s minecraft:experience_bottle 4$/);
  assert.match(gives(12)[1], /^give @s minecraft:experience_bottle 8$/);
  assert.match(gives(15)[1], /weihnachten:bratapfel.*absorption.* 8$/);
  assert.match(gives(21)[1], /weihnachten:christstollen.*hinweis\.stollen.*nutrition:6,saturation:14\.4.* 4$/);
  assert.equal(gives(23).length, 3);
  assert.match(gives(24)[1], /christstollen.* 8$/);
  assert.match(gives(24)[2], /firework_rocket.* 16$/);
  // Zugaben stapeln über die Tage: gleiche Lore ohne Tag
  assert.equal(gives(15)[1], gives(16)[1]);
  for (const n of [1, 2, 5, 7, 13]) assert.match(gives(n)[0], / 64$/, `Tag ${n}`);
  assert.doesNotMatch(gives(7)[0], /can_always_eat/);
  assert.match(gives(2)[0], /minecraft:speed",duration:200/);
  assert.match(gives(13)[0], /nutrition:6,saturation:7\.2.*minecraft:absorption",duration:600/);
  for (const n of [4, 9, 14, 18, 22, 24]) assert.ok(f[`kalender/tuer_${n}`].includes('hinweis.frierschutz'), `Tag ${n}`);
  const { dateien: d } = kalender(k.kalender);
  // Frierschutz über den Lederhelm als Basis (Vanilla-Tag, auch im Client), kein eigenes Tag
  assert.equal(d['data/minecraft/tags/item/freeze_immune_wearables.json'], undefined);
  for (const n of [4, 9, 14, 18, 22, 24]) assert.match(gives(n)[0], /^give @s minecraft:leather_helmet\[.*minecraft:attribute_modifiers=\[\],!minecraft:max_damage,!minecraft:damage\] 1$/, `Tag ${n}`);
  assert.match(gives(19)[0], /custom_data=\{winterkalender:"geschenk"\}.*consumable=/);
  assert.equal(JSON.parse(d['data/insel/advancement/kalender/geschenk.json']).rewards.function, 'insel:kalender/geschenk');
  // Platte = eine der 9 Weihnachtsplatten (Datapack weihnachtsplatten)
  assert.match(f['kalender/geschenk'], /matches 5 run function insel:kalender\/geschenk_5$/m);
  assert.match(f['kalender/geschenk_5'], /random value 1\.\.9\n/);
  assert.match(f['kalender/geschenk_5'], /matches 4 run give @s minecraft:music_disc_13\[minecraft:jukebox_playable="weihnachten:platte_stille_nacht"/);
  assert.match(f['kalender/geschenk'], /random value 1\.\.5\n.*matches 1 run give @s minecraft:golden_apple 2$/m);
  assert.match(f['kalender/geschenk'], /matches 3 run give @s minecraft:saddle 1$/m);
});
