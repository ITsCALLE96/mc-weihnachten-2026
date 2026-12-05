// Sortieren, Suchen und die Auswahl in der Adresse – ohne Bezug zur Seite, damit es sich testen lässt (../sortieren.test.mjs).
// Die Auswahl steht hinter einem ? im Hash (#/listen?sort=zahl&r=auf), so lässt sich jede Ansicht als Link weitergeben.

const entschluesselt = (t) => { try { return decodeURIComponent(t); } catch { return t; } };

export function liesHash(hash) {
  const ohne = String(hash).replace(/^#\/?/, '');
  const i = ohne.indexOf('?');
  return { teile: (i < 0 ? ohne : ohne.slice(0, i)).split('/').map(entschluesselt), p: new URLSearchParams(i < 0 ? '' : ohne.slice(i + 1)) };
}

export function baueHash(pfad, werte, vorgaben) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(werte)) if (v && v !== vorgaben[k]) p.set(k, v);
  const q = p.toString();
  return q ? `${pfad}?${q}` : pfad;
}

const vergleich = (a, b) => (typeof a === 'string' ? a.localeCompare(b, 'de', { sensitivity: 'base' }) : a - b);

// richtung 'auf' | 'ab'; ohne Wert immer hinten, Gleichstand nach Name
export function sortiere(liste, wertVon, richtung, nameVon) {
  const vorzeichen = richtung === 'ab' ? -1 : 1;
  const fehlt = (v) => v === undefined || v === null;
  return [...liste].sort((x, y) => {
    const a = wertVon(x);
    const b = wertVon(y);
    if (fehlt(a) !== fehlt(b)) return fehlt(a) ? 1 : -1;
    return (fehlt(a) ? 0 : vorzeichen * vergleich(a, b)) || vergleich(nameVon(x), nameVon(y));
  });
}

export function naechste(zustand, spalte, vorgabe) {
  if (zustand.sort !== spalte) return { sort: spalte, r: vorgabe };
  return { sort: spalte, r: zustand.r === 'ab' ? 'auf' : 'ab' };
}

export const passtName = (name, suche) => name.toLowerCase().includes(String(suche ?? '').trim().toLowerCase());

const TEILER = { strecke: 100, zeit: 1200, schaden: 20 };
export const vergleichswert = (einheit, roh) => roh / (TEILER[einheit] ?? 1);
