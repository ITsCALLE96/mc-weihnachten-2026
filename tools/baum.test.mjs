import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BAUM, TEXTUREN, baumModell } from './baum.mjs';

const WINKEL = [-45, -22.5, 0, 22.5, 45];

test('Baummodelle: erlaubter Modellraum, gültige Drehungen, UV in 0–16, nur bekannte Texturen', () => {
  for (const [name, elemente] of Object.entries(BAUM)) {
    const bekannt = Object.keys(baumModell(elemente).textures);
    for (const el of elemente) {
      for (const k of [...el.from, ...el.to]) assert.ok(k >= -16 && k <= 32, `${name}: ${k}`);
      el.from.forEach((v, i) => assert.ok(v <= el.to[i], `${name}: from > to`));
      if (el.rotation) assert.ok(WINKEL.includes(el.rotation.angle), `${name}: Winkel`);
      for (const f of Object.values(el.faces)) {
        assert.ok(bekannt.includes(f.texture.slice(1)), `${name}: ${f.texture}`);
        for (const v of f.uv) assert.ok(v >= 0 && v <= 16);
      }
    }
  }
});

test('Baum bleibt auf seinen 3×3×3 Blöcken, wird nach oben schmaler und steht auf dem Boden', () => {
  const el = BAUM.weihnachtsbaum;
  assert.equal(Math.min(...el.map((e) => e.from[1])), -8); // Boden (Größe 1, einen Block angehoben)
  assert.ok(Math.max(...el.map((e) => e.to[1])) >= 30);
  const breite = (von, bis) => Math.max(...el.filter((e) => e.from[1] >= von && e.from[1] < bis).map((e) => e.to[0] - e.from[0]));
  assert.ok(breite(0, 8) > breite(10, 16) && breite(10, 16) > breite(20, 30), `${breite(0, 8)} ${breite(10, 16)} ${breite(20, 30)}`);
  assert.ok(el.length >= 60 && el.length <= 200, `${el.length} Elemente`);
});

test('Texturen: quadratisch (sonst hielte Minecraft sie für eine Animation), Nadeln mit Lücken', () => {
  for (const [name, bauen] of Object.entries(TEXTUREN)) {
    const p = bauen();
    assert.equal(p.width, p.height, name);
    const alpha = [...p.data.filter((_, i) => i % 4 === 3)];
    assert.ok(alpha.some((a) => a === 0) && alpha.some((a) => a === 255), name);
  }
});
