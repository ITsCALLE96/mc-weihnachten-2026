// „Wo krieg ich …?“: Item oder Kategorie suchen, liefernde Farmen nach Rate sortiert (ohne DOM, damit testbar).
import { esc, kartenLink, wegpunkt, NUTZUNG, DIMENSION } from './bauwerke.js';

// Verarbeitetes zählt zur Grundsorte: [Grundsorte, so viele Grundeinheiten steckt in einem Stück]
const VERARBEITET = {
  iron_block: ['iron_ingot', 9], iron_nugget: ['iron_ingot', 1 / 9], raw_iron: ['iron_ingot', 1], raw_iron_block: ['iron_ingot', 9],
  gold_block: ['gold_ingot', 9], gold_nugget: ['gold_ingot', 1 / 9], raw_gold: ['gold_ingot', 1], raw_gold_block: ['gold_ingot', 9],
  copper_block: ['copper_ingot', 9], raw_copper: ['copper_ingot', 1], raw_copper_block: ['copper_ingot', 9],
  emerald_block: ['emerald', 9], diamond_block: ['diamond', 9], redstone_block: ['redstone', 9], coal_block: ['coal', 9],
  lapis_block: ['lapis_lazuli', 9], quartz_block: ['quartz', 4], slime_block: ['slime_ball', 9], bone_block: ['bone_meal', 9],
  hay_block: ['wheat', 9], dried_kelp: ['kelp', 1], dried_kelp_block: ['kelp', 9], melon: ['melon_slice', 9], baked_potato: ['potato', 1],
  cooked_porkchop: ['porkchop', 1], cooked_beef: ['beef', 1], cooked_mutton: ['mutton', 1], cooked_chicken: ['chicken', 1],
  cooked_rabbit: ['rabbit', 1], cooked_cod: ['cod', 1], cooked_salmon: ['salmon', 1],
  snow_block: ['snowball', 4], clay: ['clay_ball', 4], glowstone: ['glowstone_dust', 4], honeycomb_block: ['honeycomb', 4],
};

// Überschrift je Grundsorte, wo der Itemname dafür nicht taugt
const SORTE = {
  iron_ingot: 'Eisen', gold_ingot: 'Gold', copper_ingot: 'Kupfer', porkchop: 'Schweinefleisch', beef: 'Rindfleisch',
  mutton: 'Hammelfleisch', chicken: 'Hühnchen', rabbit: 'Kaninchen', cod: 'Kabeljau', salmon: 'Lachs', xp: 'XP',
};

export const KATEGORIEN = {
  Essen: 'porkchop beef mutton chicken rabbit cod salmon egg bread wheat carrot golden_carrot potato beetroot pumpkin pumpkin_pie melon_slice kelp apple sweet_berries glow_berries cookie honey_bottle',
  XP: 'xp experience_bottle',
  Metalle: 'iron_ingot gold_ingot copper_ingot coal',
  Edelsteine: 'emerald diamond quartz lapis_lazuli amethyst_shard',
  'Mob-Beute': 'bone bone_meal arrow gunpowder string spider_eye rotten_flesh slime_ball magma_cream ender_pearl blaze_rod ghast_tear breeze_rod shulker_shell ink_sac glow_ink_sac leather feather white_wool',
  Redstone: 'redstone glowstone_dust slime_ball',
  Baustoffe: 'cobblestone stone basalt obsidian ice snowball clay_ball moss_block bamboo cactus sugar_cane oak_log spruce_log birch_log jungle_log acacia_log dark_oak_log cherry_log mangrove_log',
};

const falte = (t) => String(t ?? '').toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss').replace(/[^a-z0-9]/g, '');
const zahl = (n) => Math.round(n).toLocaleString('de-DE');

export function finde(bauwerke, anfrage) {
  const gesucht = falte(anfrage);
  const leer = { gruppen: [], ohneAngabe: [] };
  if (!gesucht) return leer;
  const farmen = bauwerke.filter((b) => b.art === 'farm');
  const eintraege = farmen.flatMap((bauwerk) => (bauwerk.raten ?? []).map((e) => {
    const [sorte, faktor] = VERARBEITET[e.item] ?? [e.item, 1];
    return { bauwerk, ...e, sorte, proStunde: e.menge === null ? null : e.menge * faktor, faktor };
  }));
  const titel = (sorte) => SORTE[sorte] ?? eintraege.find((e) => e.item === sorte)?.name ?? eintraege.find((e) => e.sorte === sorte).name;
  const kategorie = Object.entries(KATEGORIEN).find(([k]) => falte(k) === gesucht)?.[1].split(' ');
  const sorten = new Set(eintraege
    .filter((e) => (kategorie ? kategorie.includes(e.sorte) : [e.name, e.item, titel(e.sorte)].some((t) => falte(t).includes(gesucht))))
    .map((e) => e.sorte));
  const gruppen = [...sorten]
    .map((sorte) => ({
      sorte,
      titel: titel(sorte),
      treffer: eintraege.filter((e) => e.sorte === sorte).sort((a, b) => (b.proStunde ?? -1) - (a.proStunde ?? -1)),
    }))
    .sort((a, b) => a.titel.localeCompare(b.titel, 'de'));
  // Farmen, die noch keine Items eingetragen haben: über Name, Typ und Freitext finden
  const woerter = kategorie ? [falte(anfrage)] : [gesucht];
  const ohneAngabe = farmen.filter((b) => !b.raten?.length && [b.name, b.typ, b.rate].some((t) => woerter.some((w) => falte(t).includes(w))));
  return { gruppen, ohneAngabe };
}

function orte(b, mitKarte) {
  return `<p class="wo-ort">${esc(NUTZUNG[b.nutzung])} · ${Number(b.x)} ${Number(b.y)} ${Number(b.z)} · ${esc(DIMENSION[b.dimension])}</p>
  <details><summary>Wegpunkt für Xaero</summary><code class="wegpunkt">${esc(wegpunkt(b))}</code></details>
  <p class="bauwerk-links">${mitKarte ? `<a class="knopf hell" href="${esc(kartenLink(b))}">Auf der Karte zeigen</a>` : ''}<a href="${esc(b.discord)}" target="_blank" rel="noopener noreferrer">Im Discord fragen</a></p>`;
}

function zeile(t, mitKarte) {
  const umgerechnet = t.faktor !== 1 && t.menge !== null;
  const rate = t.menge === null ? 'wird gemessen'
    : `${umgerechnet ? `${zahl(t.menge)} ${esc(t.name)}/h · entspricht ` : ''}<strong>${zahl(t.proStunde)}/h</strong>${umgerechnet ? '' : ` ${esc(t.name)}`}${t.gemessen ? ' (vom Server gemessen)' : ''}`;
  return `<li class="bauwerk"><h3>${esc(t.bauwerk.name)}</h3><p class="bauwerk-typ">${rate}</p>${orte(t.bauwerk, mitKarte)}</li>`;
}

export function trefferHtml(bauwerke, anfrage, mitKarte) {
  if (!falte(anfrage)) return '';
  const { gruppen, ohneAngabe } = finde(bauwerke, anfrage);
  if (!gruppen.length && !ohneAngabe.length) return '<p class="leer">Nichts gefunden. Das baut noch keiner. Deine Chance.</p>';
  const block = (titel, zeilen) => `<h2 class="wo-sorte">${titel}</h2><ul class="bauwerke">${zeilen}</ul>`;
  return gruppen.map((g) => block(esc(g.titel), g.treffer.map((t) => zeile(t, mitKarte)).join(''))).join('')
    + (ohneAngabe.length ? block('Vielleicht auch (ohne Item-Angabe)', ohneAngabe.map((b) => `<li class="bauwerk"><h3>${esc(b.name)}</h3><p class="bauwerk-typ">${esc(b.typ)}${b.rate ? ` · ${esc(b.rate)}` : ''}</p>${orte(b, mitKarte)}</li>`).join('')) : '');
}

export function sucheHtml() {
  return `<label class="wo-suche">Item oder Kategorie<input type="search" data-wo placeholder="Eisen, Essen, XP …" autocomplete="off"></label>
  <p class="bauwerk-chips">${Object.keys(KATEGORIEN).map((k) => `<button type="button" class="chip" data-kategorie="${k}">${k}</button>`).join('')}</p>
  <div data-treffer aria-live="polite"></div>`;
}
