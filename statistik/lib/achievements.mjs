// Achievements-Reiter: was fehlt einem Spieler noch bei den Vanilla-Fortschritten (ohne Rezepte, ohne Datapacks)?
// Soll-Liste: daten/advancements.json (aus dem Server-Jar 26.3: Fortschritt → Gruppen von Kriterien; eine Gruppe ist erfüllt,
// sobald eines ihrer Kriterien erreicht ist, der Fortschritt, wenn alle Gruppen erfüllt sind). Ist-Stand: players/advancements/<uuid>.json.
// Neue Version → Datei neu aus dem Jar erzeugen (siehe README).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const DEFINITIONEN = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'daten', 'advancements.json'), 'utf8'));

const KATEGORIEN = { story: 'Minecraft', nether: 'Nether', end: 'Das Ende', adventure: 'Abenteuer', husbandry: 'Landwirtschaft' };

// Sprachschlüssel, die nicht aus der Kennung folgen (aus dem Jar 26.3)
const SCHLUESSEL = {
  'adventure/read_power_of_chiseled_bookshelf': 'advancements.adventure.read_power_from_chiseled_bookshelf',
  'husbandry/bred_all_animals': 'advancements.husbandry.breed_all_animals',
  'husbandry/obtain_netherite_hoe': 'advancements.husbandry.netherite_hoe',
};

const BIOME = {
  badlands: 'Tafelberge', bamboo_jungle: 'Bambusdschungel', beach: 'Strand', birch_forest: 'Birkenwald', cherry_grove: 'Kirschhain',
  cold_ocean: 'Kalter Ozean', dappled_forest: 'Gesprenkelter Wald', dark_forest: 'Dunkler Wald', deep_cold_ocean: 'Tiefer kalter Ozean',
  deep_dark: 'Tiefen Dunkel', deep_frozen_ocean: 'Tiefer gefrorener Ozean', deep_lukewarm_ocean: 'Tiefer lauwarmer Ozean',
  deep_ocean: 'Tiefer Ozean', desert: 'Wüste', dripstone_caves: 'Tropfsteinhöhlen', eroded_badlands: 'Erodierte Tafelberge',
  flower_forest: 'Blumenwald', forest: 'Wald', frozen_ocean: 'Gefrorener Ozean', frozen_peaks: 'Gefrorene Gipfel', frozen_river: 'Gefrorener Fluss',
  grove: 'Hain', ice_spikes: 'Eiszapfen-Ebene', jagged_peaks: 'Zackengipfel', jungle: 'Dschungel', lukewarm_ocean: 'Lauwarmer Ozean',
  lush_caves: 'Üppige Höhlen', mangrove_swamp: 'Mangrovensumpf', meadow: 'Wiese', mushroom_fields: 'Pilzinsel', ocean: 'Ozean',
  old_growth_birch_forest: 'Alter Birkenwald', old_growth_pine_taiga: 'Alte Kiefern-Taiga', old_growth_spruce_taiga: 'Alte Fichten-Taiga',
  pale_garden: 'Bleicher Garten', plains: 'Ebene', river: 'Fluss', savanna: 'Savanne', savanna_plateau: 'Savannenplateau',
  snowy_beach: 'Verschneiter Strand', snowy_plains: 'Verschneite Ebene', snowy_slopes: 'Verschneite Hänge', snowy_taiga: 'Verschneite Taiga',
  sparse_jungle: 'Lichter Dschungel', stony_peaks: 'Steingipfel', stony_shore: 'Steinige Küste', sulfur_caves: 'Schwefelhöhlen',
  sunflower_plains: 'Sonnenblumenebene', swamp: 'Sumpf', taiga: 'Taiga', warm_ocean: 'Warmer Ozean', windswept_forest: 'Windgepeitschter Wald',
  windswept_gravelly_hills: 'Windgepeitschte Kieshügel', windswept_hills: 'Windgepeitschte Hügel', windswept_savanna: 'Windgepeitschte Savanne',
  wooded_badlands: 'Bewaldete Tafelberge', nether_wastes: 'Nether-Ödnis', soul_sand_valley: 'Seelensandtal', crimson_forest: 'Purpurwald',
  warped_forest: 'Wirrwald', basalt_deltas: 'Basaltdeltas',
};
const KATZEN = { all_black: 'Komplett schwarze Katze', black: 'Schwarze Katze (Smoking)', british_shorthair: 'Britisch Kurzhaar', calico: 'Kalikokatze', jellie: 'Jellie', persian: 'Perserkatze', ragdoll: 'Ragdoll', red: 'Rote Katze', siamese: 'Siamkatze', tabby: 'Tabby', white: 'Weiße Katze' };
const WOELFE = { ashen: 'Aschgrauer Wolf', black: 'Schwarzer Wolf', chestnut: 'Kastanienbrauner Wolf', pale: 'Blasser Wolf', rusty: 'Rostiger Wolf', snowy: 'Verschneiter Wolf', spotted: 'Gefleckter Wolf', striped: 'Gestreifter Wolf', woods: 'Waldwolf' };
const FROESCHE = { cold: 'Kalter Frosch', temperate: 'Gemäßigter Frosch', warm: 'Warmer Frosch' };
const SCHERBEN = { desert_pyramid: 'Wüstentempel', desert_well: 'Wüstenbrunnen', ocean_ruin_cold: 'Kalte Ozeanruine', ocean_ruin_warm: 'Warme Ozeanruine', trail_ruins_rare: 'Pfadruinen (selten)', trail_ruins_common: 'Pfadruinen (häufig)', has_sherd: 'Eine Scherbe besitzen' };
const MUSTER = { rib: 'Rippen', silence: 'Stille', snout: 'Rüssel', spire: 'Turmspitze', tide: 'Gezeiten', vex: 'Plagegeist', ward: 'Wächter', wayfinder: 'Wegfinder' };

// Name eines Kriteriums; `de` = Sprachdatei (Mobs, Essen), sonst die Tabellen oben, zuletzt die rohe Kennung
export function kriteriumName(fortschritt, kriterium, de = {}) {
  const k = kriterium.replace(/^minecraft:/, '');
  const f = fortschritt.replace(/^minecraft:/, '');
  if (f === 'adventure/adventuring_time' || f === 'nether/explore_nether') return BIOME[k] ?? k;
  if (f === 'husbandry/complete_catalogue') return KATZEN[k] ?? k;
  if (f === 'husbandry/whole_pack') return WOELFE[k] ?? k;
  if (f === 'husbandry/leash_all_frog_variants') return FROESCHE[k] ?? k;
  if (f === 'adventure/salvage_sherd') return SCHERBEN[k] ?? k;
  if (f === 'adventure/trim_with_all_exclusive_armor_patterns') {
    const m = /^armor_trimmed_minecraft:(\w+?)_armor_trim/.exec(k);
    return m ? (MUSTER[m[1]] ?? m[1]) : k;
  }
  if (f === 'husbandry/balanced_diet') return de[`item.minecraft.${k}`] ?? k;
  return de[`entity.minecraft.${k}`] ?? de[`item.minecraft.${k}`] ?? de[`block.minecraft.${k}`] ?? k;
}

// Aufgabenliste: [{ id, kat, titel, beschr, teil?: [Name je Gruppe] }]; `teil` nur bei Fortschritten mit mehreren Gruppen
export function baueAufgaben(de = {}, defs = DEFINITIONEN) {
  return Object.keys(defs).sort().map((id) => {
    const [kat, ...rest] = id.split('/');
    const schluessel = SCHLUESSEL[id] ?? `advancements.${kat}.${rest.join('.')}`;
    const gruppen = defs[id];
    const a = { id, kat: KATEGORIEN[kat] ?? kat, titel: de[`${schluessel}.title`] ?? rest.join(' '), beschr: de[`${schluessel}.description`] ?? '' };
    if (gruppen.length >= 2) {
      a.teil = gruppen.map((g) => (g.length === 1 ? kriteriumName(id, g[0], de) : `Eines von: ${g.map((c) => kriteriumName(id, c, de)).join(', ')}`));
    }
    return a;
  });
}

// Fortschrittsdatei eines Spielers → { erledigt: [ids], teil: { id: [Nummern der erfüllten Gruppen] } } (teil nur für offene Fortschritte)
export function spielerStand(json, defs = DEFINITIONEN) {
  const erledigt = [];
  const teil = {};
  for (const [id, gruppen] of Object.entries(defs)) {
    const eintrag = json?.[`minecraft:${id}`];
    if (eintrag?.done === true) { erledigt.push(id); continue; }
    if (gruppen.length < 2) continue;
    const erreicht = new Set(Object.keys(eintrag?.criteria ?? {}));
    const ok = [];
    gruppen.forEach((g, i) => { if (g.some((c) => erreicht.has(c))) ok.push(i); });
    if (ok.length) teil[id] = ok;
  }
  return { erledigt, teil };
}

// Gesamtpaket für den Export: nur sichtbare Spieler
export function baueAchievements({ fortschritte, sichtbar, de }) {
  const spieler = {};
  for (const [uuid, json] of fortschritte) if (sichtbar(uuid)) spieler[uuid] = spielerStand(json);
  return { aufgaben: baueAufgaben(de), spieler };
}
