// Weihnachtsbaum zum Selberschmücken (Pascal 05.12., Optik überarbeitet): ein einziges item_display mit Astkränzen aus
// eigenen Nadel-Texturen statt glatter Klötze. Modell bei Größe 1 und um einen Block angehoben: y −8 ist der Boden,
// 16 Einheiten sind ein Block. Die Plätze für den Schmuck stehen in serverwahl BaumRegeln und passen zu ETAGEN.
import pngjs from 'pngjs';
import { quader } from './deko.mjs';

const { PNG } = pngjs;
const zufall = (x, y, s = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
const GRUEN = [[12, 52, 34], [18, 70, 40], [28, 92, 46], [40, 112, 54], [60, 134, 62]];
const SCHNEE = [236, 242, 248];

function bild(n, pixel) {
  const p = new PNG({ width: n, height: n });
  p.data.fill(0);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = pixel(x, y);
    if (c) p.data.set([...c, 255], (y * n + x) * 4);
  }
  return p;
}
const ton = (i) => GRUEN[Math.max(0, Math.min(GRUEN.length - 1, Math.round(i)))];

export const TEXTUREN = {
  // Astkranz von oben: Stern mit acht Spitzen, innen dunkel, außen heller, etwas Schnee auf den Spitzen
  tanne_kranz: () => bild(32, (x, y) => {
    const dx = x - 15.5, dy = y - 15.5, d = Math.hypot(dx, dy), w = Math.atan2(dy, dx);
    const spitze = Math.abs(Math.cos(4 * w)) ** 2.5;
    const rand = 16 * (0.66 + 0.34 * spitze) - zufall(Math.round(w * 22), 1) * 2.4;
    if (d > rand || (d > rand * 0.55 && zufall(x, y) < 0.16)) return null;
    if (d > rand - 2.2 && spitze > 0.55 && zufall(x, y, 5) < 0.55) return SCHNEE;
    return ton((d / 16) * 3.4 + zufall(Math.round(w * 18), 2) * 2 - 0.6 + (zufall(x, y, 3) - 0.5));
  }),
  // einzelner Wedel, Spitze nach rechts (+u)
  tanne_zweig_x: () => bild(32, (x, y) => wedel(x, y)),
  // derselbe Wedel, Spitze nach unten (+v)
  tanne_zweig_z: () => bild(32, (x, y) => wedel(y, x)),
  // dichter Kern, damit man nicht durch den Baum sieht
  tanne_kern: () => bild(16, (x, y) => (zufall(x, y, 9) < 0.1 ? null : ton(zufall((x + y) >> 1, y, 4) * 2.6))),
};

function wedel(laengs, quer) {
  const q = quer - 15.5, halb = 11.5 * (1 - laengs / 33) + 1.2 - ((laengs + Math.abs(q)) % 4) * 0.9;
  if (Math.abs(q) > halb) return null;
  if (Math.abs(q) < 0.9 && laengs < 22) return [84, 56, 34];
  if (laengs > 24 && zufall(laengs, quer, 6) < 0.35) return SCHNEE;
  if (zufall(laengs, quer, 7) < 0.1) return null;
  return ton((laengs / 32) * 2.2 + (((laengs + Math.round(Math.abs(q))) % 3) - 1) + 1.2);
}

const flaeche = (textur, uv = [0, 0, 16, 16]) => ({ uv, texture: textur });
const dreh = (angle, axis, origin) => (angle ? { rotation: { angle, axis, origin } } : {});

function kranz(y, r, winkel) {
  return { from: [8 - r, y, 8 - r], to: [8 + r, y, 8 + r], faces: { up: flaeche('#kranz'), down: flaeche('#kranz') }, ...dreh(winkel, 'y', [8, y, 8]) };
}

// vier Wedel nach den Seiten, außen 22,5° nach unten geneigt
function wedelKranz(y, r) {
  const b = r * 0.42, o = [8, y, 8], x = '#zweig_x', z = '#zweig_z';
  return [
    { from: [8, y, 8 - b], to: [8 + r, y, 8 + b], faces: { up: flaeche(x), down: flaeche(x) }, ...dreh(-22.5, 'z', o) },
    { from: [8 - r, y, 8 - b], to: [8, y, 8 + b], faces: { up: flaeche(x, [16, 0, 0, 16]), down: flaeche(x, [16, 0, 0, 16]) }, ...dreh(22.5, 'z', o) },
    { from: [8 - b, y, 8], to: [8 + b, y, 8 + r], faces: { up: flaeche(z), down: flaeche(z, [0, 16, 16, 0]) }, ...dreh(22.5, 'x', o) },
    { from: [8 - b, y, 8 - r], to: [8 + b, y, 8], faces: { up: flaeche(z, [0, 16, 16, 0]), down: flaeche(z) }, ...dreh(-22.5, 'x', o) },
  ];
}

function kern(y0, y1, r) {
  const f = flaeche('#kern');
  return { from: [8 - r, y0, 8 - r], to: [8 + r, y1, 8 + r], faces: Object.fromEntries(['north', 'south', 'east', 'west', 'up', 'down'].map((s) => [s, f])) };
}

// Etagen von unten: Höhe des untersten Kranzes, Höhe der Etage, Halbmesser
export const ETAGEN = [[1.5, 6, 15], [7.5, 5.5, 13], [13, 5, 11], [18, 5, 8.8], [23, 4.5, 6.4]];
const FOLGE = [0, 22.5, 45, -22.5];

function tanne() {
  const el = [
    // roter Topf mit Goldrand, Erde, Stamm
    quader([5, -8, 5], [11, -4, 11], 'rot_dunkel'), quader([4.4, -4, 4.4], [11.6, -2.6, 11.6], 'rot'),
    quader([4.2, -3.4, 4.2], [11.8, -2.9, 11.8], 'gold'), quader([4.9, -2.6, 4.9], [11.1, -2.5, 11.1], 'schoko'),
    quader([6.6, -2.6, 6.6], [9.4, 8, 9.4], 'braun'),
  ];
  ETAGEN.forEach(([y, h, r], e) => {
    for (let i = 0; i < 6; i++) el.push(kranz(+(y + (h * i) / 5.4).toFixed(2), +(r * (1 - 0.1 * i)).toFixed(2), FOLGE[(i + e) % 4]));
    el.push(...wedelKranz(+(y + r * 0.38).toFixed(2), r), kern(y + 0.4, y + h, +(r * 0.3).toFixed(2)));
  });
  // Spitze: Wipfel aus schmalen Kränzen
  el.push(kern(26.5, 28.8, 1.4), kern(28.8, 31.6, 0.5), kranz(27.6, 4.6, 0), kranz(28.7, 3.8, 45), kranz(29.7, 3, 22.5), kranz(30.6, 2.3, -22.5), kranz(31.4, 1.6, 0));
  return el;
}

// Lichterkette am Baum: dünnes Kabel in sanften Bögen mit kleinen Birnchen, Halbmesser 8 Einheiten (Größe in BaumRegeln)
function lichterring() {
  const farben = ['gelb', 'rot', 'gelb', 'tuerkis'], el = [], r = 8, n = 16;
  const rund = (v) => +v.toFixed(2);
  const wuerfel = (c, h, farbe, extra) => quader(c.map((v) => rund(v - h)), c.map((v) => rund(v + h)), farbe, extra);
  const punkt = (t) => { const w = (t / n) * 2 * Math.PI; return [8 + r * Math.cos(w), 8 - Math.sin((t % 1) * Math.PI) * 0.9, 8 + r * Math.sin(w)]; };
  for (let i = 0; i < n; i++) {
    for (let s = 0; s < 7; s++) el.push(wuerfel(punkt(i + s / 7), 0.11, 'gruen_dunkel'));
    const [x, y, z] = punkt(i + 0.5);
    el.push(wuerfel([x, y - 0.45, z], 0.45, farben[i % 4], { light_emission: 15 }));
  }
  return el;
}

export const BAUM = { weihnachtsbaum: tanne(), lichterkette_baum: lichterring() };

export function baumModell(elemente) {
  return {
    textures: {
      p: 'weihnachten:item/deko_palette', kranz: 'weihnachten:item/tanne_kranz', zweig_x: 'weihnachten:item/tanne_zweig_x',
      zweig_z: 'weihnachten:item/tanne_zweig_z', kern: 'weihnachten:item/tanne_kern', particle: 'weihnachten:item/tanne_kern',
    },
    elements: elemente,
    display: {
      gui: { rotation: [30, 225, 0], scale: [0.4, 0.4, 0.4], translation: [0, -2, 0] }, ground: { translation: [0, 2, 0], scale: [0.25, 0.25, 0.25] },
      fixed: { scale: [0.4, 0.4, 0.4] }, thirdperson_righthand: { rotation: [75, 45, 0], translation: [0, 2.5, 0], scale: [0.22, 0.22, 0.22] },
      firstperson_righthand: { rotation: [0, 45, 0], scale: [0.25, 0.25, 0.25] },
    },
  };
}
