import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baueQuestbuch, baueErkennung, pruefeAbdeckung, baueDetails , vanillaZuordnung } from './questbuch.mjs';

const REPO = join(fileURLToPath(import.meta.url), '..', '..');

const vanilla = new Map([
  ['story/mine_stone', {
    criteria: { get_stone: { trigger: 'minecraft:inventory_changed', conditions: { items: [{ items: '#minecraft:stone_tool_materials' }] } } },
    requirements: [['get_stone']],
    display: { title: { translate: 'advancements.story.mine_stone.title' }, icon: { id: 'minecraft:wooden_pickaxe' } },
    rewards: { experience: 10 },
  }],
  ['story/enter_the_nether', { criteria: { n: { trigger: 'minecraft:changed_dimension', conditions: { to: 'minecraft:the_nether' } } }, requirements: [['n']], display: { title: { translate: 'advancements.story.enter_the_nether.title' }, icon: { id: 'minecraft:flint_and_steel' } } }],
  ['nether/root', { criteria: { n: { trigger: 'minecraft:changed_dimension', conditions: { to: 'minecraft:the_nether' } } }, requirements: [['n']], display: { title: { translate: 'advancements.nether.root.title' }, icon: { id: 'minecraft:red_nether_bricks' } } }],
]);
const text = (tun) => ({ de: { tun, tipp: 'Tipp' }, en: { tun: `${tun} (en)`, tipp: 'Tip' } });
const daten = {
  texte: { 'questbuch.meldung.start': { de: 'Start', en: 'Start' }, 'questbuch.meldung.neu': { de: 'Neu: %s', en: 'New: %s' } },
  kapitel: [
    {
      id: 'ankommen', phase: 1, icon: 'minecraft:oak_sapling', hintergrund: 'minecraft:block/snow',
      de: { titel: 'Ankommen', beschreibung: 'B' }, en: { titel: 'Getting Started', beschreibung: 'B' },
      andenken: { item: 'lebkuchen', parent: 'stein', icon: 'minecraft:cookie', de: { titel: 'A', tun: 'T' }, en: { titel: 'A', tun: 'T' } },
      quests: [
        { id: 'stein', vanilla: 'story/mine_stone', parent: 'start', kern: true, ...text('Grab Stein ab.') },
        { id: 'regeln', parent: 'start', icon: 'minecraft:book', erkennung: 'info', de: { titel: 'Regeln', tun: 'R' }, en: { titel: 'Rules', tun: 'R' } },
      ],
    },
    {
      id: 'nether', phase: 2, icon: 'minecraft:netherrack', hintergrund: 'minecraft:block/netherrack',
      de: { titel: 'Nether', beschreibung: 'B' }, en: { titel: 'The Nether', beschreibung: 'B' },
      quests: [{ id: 'portal', vanilla: ['story/enter_the_nether', 'nether/root'], parent: 'start', ...text('Portal') }],
    },
  ],
};

test('Kapitel-Start ist versteckter Reiter, nur per Befehl erreichbar', () => {
  const start = baueQuestbuch(daten, vanilla).advancements.get('ankommen/start');
  assert.equal(start.parent, undefined);
  assert.equal(start.display.hidden, true);
  assert.equal(start.criteria.freigeschaltet.trigger, 'minecraft:impossible');
  assert.deepEqual(start.display.title, { translate: 'questbuch.ankommen.titel', fallback: 'Getting Started' });
});

test('Quest übernimmt Vanilla-Bedingungen, Vanilla-Titel und keine Vanilla-Belohnung', () => {
  const { advancements, lang } = baueQuestbuch(daten, vanilla);
  const stein = advancements.get('ankommen/stein');
  assert.deepEqual(stein.criteria, vanilla.get('story/mine_stone').criteria);
  assert.deepEqual(stein.requirements, [['get_stone']]);
  assert.deepEqual(stein.display.title, { translate: 'advancements.story.mine_stone.title' });
  assert.equal(stein.display.icon.id, 'minecraft:wooden_pickaxe');
  assert.equal(stein.display.show_toast, false);
  assert.deepEqual(stein.rewards, { function: 'leitfaden:andenken/ankommen' });
  const tun = stein.display.description[1];
  assert.deepEqual(tun, { translate: 'questbuch.ankommen.stein.tun', fallback: 'Grab Stein ab. (en)' });
  assert.equal(lang.de['questbuch.ankommen.stein.tun'], 'Grab Stein ab.');
  assert.equal(lang.en['questbuch.ankommen.stein.tun'], 'Grab Stein ab. (en)');
});

test('jeder Übersetzungsschlüssel hat einen englischen fallback und steht in beiden Sprachdateien', () => {
  const { advancements, lang } = baueQuestbuch(daten, vanilla);
  const schluessel = [];
  const sammle = (x) => {
    if (Array.isArray(x)) x.forEach(sammle);
    else if (x && typeof x === 'object') {
      if (x.translate && !x.translate.startsWith('advancements.')) {
        assert.equal(typeof x.fallback, 'string', x.translate);
        schluessel.push(x.translate);
      }
      Object.values(x).forEach(sammle);
    }
  };
  for (const a of advancements.values()) sammle(a.display);
  for (const k of schluessel) {
    assert.ok(k in lang.de, `${k} fehlt in de`);
    assert.ok(k in lang.en, `${k} fehlt in en`);
  }
});

test('Andenken: erst wenn alle ★-Quests geschafft, Belohnung ist das Item', () => {
  const { advancements, funktionen } = baueQuestbuch(daten, vanilla);
  assert.deepEqual(advancements.get('ankommen/andenken').rewards, { function: 'leitfaden:items/lebkuchen' });
  assert.equal(advancements.get('ankommen/andenken').criteria.andenken.trigger, 'minecraft:impossible');
  assert.match(funktionen.get('andenken/ankommen').join('\n'), /advancements=\{leitfaden:ankommen\/stein=true\}\] run advancement grant @s only leitfaden:ankommen\/andenken/);
});

test('Freischaltung: Kapitel ab Phase, Info-Tipps sofort abgehakt, Meldung bei neuem Kapitel', () => {
  const { funktionen } = baueQuestbuch(daten, vanilla);
  const akt = funktionen.get('questbuch/aktualisieren').join('\n');
  assert.match(akt, /matches 1\.\. unless entity @s\[advancements=\{leitfaden:ankommen\/start=true\}\] run function leitfaden:questbuch\/neu\/ankommen/);
  assert.match(akt, /matches 2\.\. .* run function leitfaden:questbuch\/neu\/nether/);
  assert.match(akt, /scoreboard players operation @s lf_stand = #phase lf_phase$/);
  const neu = funktionen.get('questbuch/neu/ankommen').join('\n');
  assert.match(neu, /advancement grant @s only leitfaden:ankommen\/regeln/);
  assert.match(neu, /questbuch\.meldung\.start/);
  assert.match(funktionen.get('questbuch/neu/nether').join('\n'), /questbuch\.meldung\.neu.*questbuch\.nether\.titel/);
});

test('Abgleich reicht schon erreichte Vanilla-Fortschritte nach, auch zusammengelegte', () => {
  const akt = baueQuestbuch(daten, vanilla).funktionen.get('questbuch/aktualisieren').join('\n');
  assert.match(akt, /advancements=\{minecraft:story\/mine_stone=true\}\] run advancement grant @s only leitfaden:ankommen\/stein/);
  assert.match(akt, /advancements=\{minecraft:story\/enter_the_nether=true,minecraft:nether\/root=true\}\] run advancement grant @s only leitfaden:nether\/portal/);
});

test('zusammengelegte Quests brauchen gleiche Bedingungen', () => {
  const anders = new Map(vanilla);
  anders.set('nether/root', { ...vanilla.get('nether/root'), criteria: { x: { trigger: 'minecraft:tick' } } });
  assert.throws(() => baueQuestbuch(daten, anders), /andere Bedingungen/);
});

test('Bonus-Erkennung extern: nur per advancement grant von außen (Plugin), nie beim Freischalten', () => {
  assert.deepEqual(baueErkennung({ extern: 'spende' }), { criteria: { spende: { trigger: 'minecraft:impossible' } } });
});

test('Bonus-Erkennung: Gleiten, Blöcke, Inventar, Tragen, Bauwerk', () => {
  assert.equal(baueErkennung('info').criteria.info.trigger, 'minecraft:impossible');
  assert.deepEqual(baueErkennung({ gleiten: true }).criteria.gleiten.conditions.player.predicate, { 'minecraft:flags': { is_fall_flying: true } });
  assert.deepEqual(baueErkennung({ gesetzt: ['minecraft:torch', 'minecraft:wall_torch'] }).requirements, [['torch', 'wall_torch']]);
  assert.equal(baueErkennung({ inventar: ['minecraft:spyglass'] }).criteria.spyglass.trigger, 'minecraft:inventory_changed');
  assert.deepEqual(baueErkennung({ tragen: { head: 'minecraft:carved_pumpkin' } }).criteria.head.conditions.player.predicate, { 'minecraft:equipment': { head: { items: 'minecraft:carved_pumpkin' } } });
  assert.equal(baueErkennung({ bauwerk: '#minecraft:village' }).criteria.bauwerk.conditions.player.predicate['minecraft:location'].structures, '#minecraft:village');
});

test('Abdeckung meldet fehlende, doppelte und unbekannte Fortschritte', () => {
  const ids = new Set(['story/mine_stone', 'story/enter_the_nether', 'nether/root', 'story/root']);
  const doppelt = structuredClone(daten);
  doppelt.kapitel[1].quests.push({ id: 'x', vanilla: ['story/mine_stone', 'story/gibtsnicht'], parent: 'start', ...text('x') });
  const fehler = pruefeAbdeckung(doppelt, ids);
  assert.ok(fehler.some((f) => f.includes('story/root fehlt')));
  assert.ok(fehler.some((f) => f.includes('story/mine_stone doppelt')));
  assert.ok(fehler.some((f) => f.includes('story/gibtsnicht gibt es in der Jar nicht')));
});

test('echtes Questbuch: jeder Vanilla-Fortschritt von 26.3 genau einmal (Liste aus der Server-Jar)', () => {
  const echt = JSON.parse(readFileSync(join(REPO, 'datapack/questbuch.json'), 'utf8'));
  const ids = new Set(readFileSync(join(REPO, 'datapack/vanilla-26.3.txt'), 'utf8').trim().split('\n'));
  assert.equal(ids.size, 126);
  assert.deepEqual(pruefeAbdeckung(echt, ids), []);
});

const spiel = {
  rezepte: new Map([['minecraft:crafting_table', 'minecraft:crafting_shaped'], ['minecraft:oak_planks', 'minecraft:crafting_shapeless'], ['minecraft:firework_rocket', 'minecraft:crafting_special_firework_rocket']]),
  items: new Set(['minecraft:crafting_table', 'minecraft:oak_log']),
  biome: new Set(['minecraft:forest']), biomTags: new Set(['minecraft:is_taiga']), itemTags: new Set(['minecraft:logs']),
};

test('Detail-Datei im Format Quest-Details v1: Schritte, Rezept, Fundort mit Höhe von/bis', () => {
  const schritte = { 'ankommen/stein': {
    schritte: [{ de: 'Hau Holz', en: 'Chop wood', items: ['#minecraft:logs'] }, { de: 'Werkbank', en: 'Table', items: ['minecraft:crafting_table'], rezept: 'minecraft:crafting_table' }],
    fundort: [{ de: 'Wald', en: 'Forest', biome: ['minecraft:forest', '#minecraft:is_taiga'], hoehe: [60, 120], dimension: 'minecraft:overworld' }],
  } };
  const { dateien, lang } = baueDetails(schritte, daten, spiel);
  const d = dateien.get('ankommen/stein');
  assert.deepEqual(d.schritte[1], { text: { translate: 'questbuch.ankommen.stein.schritt.2', fallback: 'Table' }, items: ['minecraft:crafting_table'], rezept: 'minecraft:crafting_table' });
  assert.deepEqual(d.fundort[0].hoehe, { von: 60, bis: 120 });
  assert.equal(d.fundort[0].text.translate, 'questbuch.ankommen.stein.fundort.1');
  assert.equal(lang.de['questbuch.ankommen.stein.schritt.1'], 'Hau Holz');
  assert.equal(lang.en['questbuch.ankommen.stein.fundort.1'], 'Forest');
});

test('Detail-Dateien: unbekannte Quest, Rezept, Biom, Item-Tag und fehlende Sprache brechen ab', () => {
  const kaputt = {
    'ankommen/gibtsnicht': { schritte: [{ de: 'x', en: 'x' }] },
    'ankommen/stein': { schritte: [{ de: 'x', items: ['#minecraft:quatsch'], rezept: 'minecraft:quatsch' }], fundort: [{ de: 'a', en: 'b', biome: ['minecraft:mond'] }] },
  };
  assert.throws(() => baueDetails(kaputt, daten, spiel), (e) => ['Quest gibt es nicht', 'Text DE/EN fehlt', 'Item-Tag #minecraft:quatsch', 'Rezept minecraft:quatsch', 'Biom minecraft:mond'].every((s) => e.message.includes(s)));
});

test('ausgeblendetes Kapitel (aktiv: false): kein Reiter, keine Funktion, keine Texte, keine Detail-Datei', () => {
  const mit = structuredClone(daten);
  mit.kapitel.push({ id: 'mission', aktiv: false, phase: 3, icon: 'minecraft:compass', hintergrund: 'minecraft:block/stone',
    de: { titel: 'Server-Mission', beschreibung: 'B' }, en: { titel: 'Server Mission', beschreibung: 'B' },
    quests: [{ id: 'ziel', parent: 'start', icon: 'minecraft:compass', erkennung: 'info', de: { titel: 'Z', tun: 'T' }, en: { titel: 'Z', tun: 'T' } }] });
  const { advancements, funktionen, lang } = baueQuestbuch(mit, vanilla);
  assert.ok(![...advancements.keys()].some((k) => k.startsWith('mission/')));
  assert.ok(!funktionen.has('questbuch/neu/mission'));
  assert.doesNotMatch(funktionen.get('questbuch/aktualisieren').join('\n'), /mission/);
  assert.ok(!Object.keys(lang.de).some((k) => k.startsWith('questbuch.mission')));
  const { dateien } = baueDetails({ 'mission/ziel': { schritte: [{ de: 'x', en: 'x' }] } }, mit, spiel);
  assert.equal(dateien.size, 0);
});

test('Vanilla-Fortschritt nur in einem ausgeblendeten Kapitel gilt als fehlend', () => {
  const ids = new Set(['story/mine_stone', 'story/enter_the_nether', 'nether/root']);
  const aus = structuredClone(daten);
  aus.kapitel[1].aktiv = false;
  assert.ok(pruefeAbdeckung(aus, ids).some((f) => f.includes('story/enter_the_nether fehlt')));
});

test('echtes Questbuch: Server-Mission ist vorerst ausgeblendet (Pascal 24.10.)', () => {
  const echt = JSON.parse(readFileSync(join(REPO, 'datapack/questbuch.json'), 'utf8'));
  assert.equal(echt.kapitel.find((k) => k.id === 'mission').aktiv, false);
});

test('Detail-Dateien: Sonderrezept ohne Raster und Block ohne Item werden gemeldet', () => {
  const s = { 'ankommen/stein': { schritte: [{ de: 'x', en: 'x', items: ['minecraft:end_gateway'], rezept: 'minecraft:firework_rocket' }] } };
  assert.throws(() => baueDetails(s, daten, spiel), (e) => /end_gateway ist kein Item/.test(e.message) && /Sonderrezept/.test(e.message));
});

test('Lebkuchen-Andenken: 16 Stück, sättigt wie Brot, Lore „Essbar“, Tipp sagt es', () => {
  const befehl = readFileSync(join(REPO, 'datapack/leitfaden/data/leitfaden/function/items/lebkuchen.mcfunction'), 'utf8').trim();
  assert.match(befehl, /minecraft:food=\{nutrition:5,saturation:6\.0f\}/);
  assert.match(befehl, /item\.weihnachten\.kalender\.hinweis\.essen/);
  assert.match(befehl, /] 16$/);
  const echt = JSON.parse(readFileSync(join(REPO, 'datapack/questbuch.json'), 'utf8'));
  const a = echt.kapitel.find((k) => k.id === 'ankommen').andenken;
  assert.match(a.de.tipp, /satt/);
  assert.match(a.en.tipp, /fills you up/);
});

const KLEIN = { kapitel: [
  { id: 'nether', quests: [
    { id: 'portal', vanilla: ['story/enter_the_nether', 'nether/root'] },
    { id: 'wurzel2', vanilla: ['nether/root'] },
    { id: 'bonus', erkennung: 'info' },
  ] },
  { id: 'mission', aktiv: false, quests: [{ id: 'x', vanilla: 'story/root' }] },
] };

test('Vanilla-Zuordnung: erste Nennung gewinnt, weitere füllen Lücken, ausgeblendete Kapitel fehlen', () => {
  const z = vanillaZuordnung(KLEIN);
  assert.deepEqual(z, { 'minecraft:nether/root': 'nether/wurzel2', 'minecraft:story/enter_the_nether': 'nether/portal' });
});

const SPIEL = { rezepte: new Map(), biome: new Set(), biomTags: new Set(), itemTags: new Set(), items: new Set(['minecraft:obsidian', 'minecraft:flint_and_steel', 'minecraft:purple_stained_glass_pane', 'minecraft:lava_bucket']) };
const PLAN = () => ({ 'nether/portal': {
  schritte: [{ de: 'a', en: 'a' }],
  bauplan: { de: 'Rahmen', en: 'Frame', legende: { O: 'minecraft:obsidian' }, reihen: ['.OO.', 'OxxO', '.OO.'], zuenden: { zeichen: 'x', item: 'minecraft:flint_and_steel', fuellung: 'minecraft:purple_stained_glass_pane' } },
  varianten: [{ titel: { de: 'Gießen', en: 'Casting' }, de: 'Lava', en: 'Lava', items: ['minecraft:lava_bucket'] }],
} });

test('Detail-Dateien: Bauplan und Varianten mit Übersetzungsschlüsseln', () => {
  const { dateien, lang } = baueDetails(PLAN(), KLEIN, SPIEL);
  const d = dateien.get('nether/portal');
  assert.deepEqual(d.bauplan.text, { translate: 'questbuch.nether.portal.bauplan', fallback: 'Frame' });
  assert.deepEqual(d.bauplan.reihen, ['.OO.', 'OxxO', '.OO.']);
  assert.equal(d.bauplan.zuenden.item, 'minecraft:flint_and_steel');
  assert.deepEqual(d.varianten[0].titel, { translate: 'questbuch.nether.portal.variante.1.titel', fallback: 'Casting' });
  assert.deepEqual(d.varianten[0].items, ['minecraft:lava_bucket']);
  assert.equal(lang.de['questbuch.nether.portal.variante.1'], 'Lava');
});

test('Detail-Dateien: unbekanntes Zeichen, zu großer Plan und falsches Item werden gemeldet', () => {
  const s = PLAN();
  s['nether/portal'].bauplan.reihen = ['O?OOOOOOOO'];
  s['nether/portal'].varianten[0].items = ['minecraft:gibtsnicht'];
  assert.throws(() => baueDetails(s, KLEIN, SPIEL), (e) => /Zeichen \?/.test(e.message) && /größer als 9/.test(e.message) && /gibtsnicht/.test(e.message));
});

test('pfad ändert nur den Advancement-Pfad (Reiter-Reihenfolge), Textschlüssel bleiben; leeres Kapitel ist ein stiller Abstandshalter', () => {
  const d = { texte: daten.texte, kapitel: [
    ...daten.kapitel,
    { id: 'info', pfad: '0server', phase: 1, icon: 'minecraft:command_block', hintergrund: 'minecraft:block/snow',
      de: { titel: 'Info', beschreibung: 'B' }, en: { titel: 'Info', beschreibung: 'B' },
      quests: [{ id: 'regeln', parent: 'start', icon: 'minecraft:book', erkennung: 'info', de: { titel: 'R', tun: 'T' }, en: { titel: 'R', tun: 'T' } },
        { id: 'mehr', parent: 'regeln', icon: 'minecraft:book', erkennung: 'info', de: { titel: 'M', tun: 'T' }, en: { titel: 'M', tun: 'T' } }] },
    { id: 'abstand', pfad: '1abstand', phase: 1, icon: 'minecraft:glass_pane', hintergrund: 'minecraft:block/snow',
      de: { titel: ' ', beschreibung: ' ' }, en: { titel: ' ', beschreibung: ' ' }, quests: [] },
  ] };
  const { advancements, funktionen, lang } = baueQuestbuch(d, vanilla);
  assert.ok(advancements.has('0server/start') && advancements.has('0server/regeln') && !advancements.has('info/start'));
  assert.equal(advancements.get('0server/regeln').parent, 'leitfaden:0server/start');
  assert.equal(advancements.get('0server/mehr').parent, 'leitfaden:0server/regeln');
  assert.equal(lang.de['questbuch.info.titel'], 'Info');
  const neu = funktionen.get('questbuch/neu/info').join('\n');
  assert.match(neu, /advancement grant @s only leitfaden:0server\/start\n/);
  assert.match(neu, /leitfaden:0server\/mehr/);
  assert.match(funktionen.get('questbuch/aktualisieren').join('\n'), /advancements=\{leitfaden:0server\/start=true\}/);
  assert.equal(advancements.get('1abstand/start').display.show_toast, false);
  const sortiert = [...advancements.keys()].filter((k) => k.endsWith('/start')).sort();
  assert.deepEqual(sortiert.slice(0, 2), ['0server/start', '1abstand/start']);
});
