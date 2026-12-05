// Die fette Pixelschrift: Ziffern müssen lesbar bleiben (Pascal 05.12.: „die 4 sieht wie ein Klecks aus“).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// liest den Umriss eines Zeichens aus einer TrueType-Datei (nur einfache Glyphen, gerade Kanten)
function umriss(datei, zeichen) {
  const d = readFileSync(join(import.meta.dirname, 'web', 'schrift', datei));
  const tab = {};
  for (let i = 0; i < d.readUInt16BE(4); i++) tab[d.toString('latin1', 12 + i * 16, 16 + i * 16)] = d.readUInt32BE(20 + i * 16);
  let glyphe;
  for (let i = 0; i < d.readUInt16BE(tab.cmap + 2); i++) {
    const s = tab.cmap + d.readUInt32BE(tab.cmap + 8 + i * 8);
    if (d.readUInt16BE(s) !== 4) continue;
    const n = d.readUInt16BE(s + 6) / 2;
    const c = zeichen.charCodeAt(0);
    for (let k = 0; k < n; k++) {
      const start = d.readUInt16BE(s + 16 + n * 2 + k * 2);
      if (c < start || c > d.readUInt16BE(s + 14 + k * 2)) continue;
      const ro = s + 16 + n * 6 + k * 2;
      const r = d.readUInt16BE(ro);
      glyphe = r === 0 ? (c + d.readInt16BE(s + 16 + n * 4 + k * 2)) & 0xffff : d.readUInt16BE(ro + r + (c - start) * 2);
    }
  }
  const lang = d.readInt16BE(tab.head + 50);
  let p = tab.glyf + (lang ? d.readUInt32BE(tab.loca + glyphe * 4) : d.readUInt16BE(tab.loca + glyphe * 2) * 2);
  const anzahl = d.readInt16BE(p);
  const enden = Array.from({ length: anzahl }, (_, i) => d.readUInt16BE(p + 10 + i * 2));
  p += 10 + anzahl * 2;
  p += 2 + d.readUInt16BE(p);
  const flags = [];
  while (flags.length <= enden.at(-1)) {
    const f = d[p++];
    flags.push(f);
    if (f & 8) for (let w = d[p++]; w > 0; w--) flags.push(f);
  }
  const achse = (kurz, gleich) => {
    let v = 0;
    return flags.map((f) => {
      if (f & kurz) v += (f & gleich ? 1 : -1) * d[p++];
      else if (!(f & gleich)) { v += d.readInt16BE(p); p += 2; }
      return v;
    });
  };
  const x = achse(2, 16);
  const y = achse(4, 32);
  return enden.map((e, i) => Array.from({ length: e - (enden[i - 1] ?? -1) }, (_, j) => {
    const n = (enden[i - 1] ?? -1) + 1 + j;
    return [x[n], y[n]];
  }));
}

// Pixelbild im 125er-Raster der Schrift, oberste Zeile zuerst
function bild(konturen) {
  const voll = (px, py) => konturen.reduce((w, k) => w + k.reduce((s, [x1, y1], i) => {
    const [x2, y2] = k[(i + 1) % k.length];
    if ((y1 <= py) === (y2 <= py) || x1 + ((py - y1) * (x2 - x1)) / (y2 - y1) <= px) return s;
    return s + (y2 > y1 ? 1 : -1);
  }, 0), 0) !== 0;
  return [4, 3, 2, 1, 0].map((z) => [1, 2, 3, 4, 5].map((s) => (voll(s * 125 + 62, z * 125 + 62) ? '#' : '.')).join(''));
}

test('fette 4 hat zwischen den beiden Strichen eine Lücke', () => {
  assert.deepEqual(bild(umriss('Silkscreen-Bold.ttf', '4')), ['##.##', '##.##', '#####', '...##', '...##']);
});

test('fette 0 bleibt wie sie war (Gegenprobe für den Leser)', () => {
  assert.deepEqual(bild(umriss('Silkscreen-Bold.ttf', '0')), ['.###.', '##.##', '##.##', '##.##', '.###.']);
});
