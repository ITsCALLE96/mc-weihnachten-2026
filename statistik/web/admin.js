// Rechnen für den Admin-Bereich (ohne DOM, damit testbar). Anzeige: admin-ansicht.js.
const STUNDE = 3600000;
// 'JJJJ-MM-TT HH' als Zählnummer; die Werte sind schon Berliner Zeit, hier wird nur gerechnet
const nummer = (s) => Date.parse(`${s.slice(0, 10)}T${s.slice(11, 13)}:00:00Z`) / STUNDE;
const text = (n) => new Date(n * STUNDE).toISOString().slice(0, 13).replace('T', ' ');

// Lückenlose Stunden bis zur letzten Messung. tage = null: alles.
export function ausschnitt(leistung, tage) {
  if (!leistung.length) return [];
  const je = new Map(leistung.map((e) => [nummer(e.stunde), e]));
  const ende = nummer(leistung.at(-1).stunde);
  const anfang = tage ? ende - tage * 24 + 1 : nummer(leistung[0].stunde);
  return Array.from({ length: ende - anfang + 1 }, (_, i) => je.get(anfang + i)
    ?? { stunde: text(anfang + i), spieler: null, tps: null, mspt: null, ram: null });
}

export const RUCKELT_UNTER = 18;

export function kennzahlen(stunden) {
  const werte = (k) => stunden.map((s) => s[k]).filter((v) => v !== null);
  const aus = (k, f) => (werte(k).length ? f(...werte(k)) : null);
  return {
    spieler: aus('spieler', Math.max),
    tps: aus('tps', Math.min),
    ruckelStunden: werte('tps').filter((v) => v < RUCKELT_UNTER).length,
    ram: aus('ram', Math.max),
  };
}
