// Verlauf auf der Startseite: Auswahl, Zeitraum, Linienstücke, Achse und Farben (ohne DOM, damit testbar)

// acht Farben für dunklen Grund (#0f1330), mit dem Prüfskript auf Unterscheidbarkeit getestet; Reihenfolge fest
export const PALETTE = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
export const GRAU = '#7d85b3';

// Mehrfachauswahl wie in einem Bericht; null = alle. Aus „alle“ wählt ein Klick nur diesen einen.
export function waehle(auswahl, id, alle) {
  if (auswahl === null) return alle.length > 1 ? [id] : null;
  const neu = auswahl.includes(id) ? auswahl.filter((x) => x !== id) : [...auswahl, id];
  return neu.length === 0 || alle.every((x) => neu.includes(x)) ? null : neu;
}

// [erster, letzter] Index der gezeigten Tage
export function bereich(tage, von, bis) {
  const a = Math.max(0, tage.indexOf(von));
  const b = tage.includes(bis) ? tage.indexOf(bis) : tage.length - 1;
  return a <= b ? [a, b] : [b, a];
}

// zusammenhängende Stücke [[index, wert], …]; null ist eine Lücke und wird nie überbrückt
export function stuecke(reihe, von, bis) {
  const aus = [];
  let offen = null;
  for (let i = von; i <= bis; i++) {
    if (reihe[i] === null || reihe[i] === undefined) { offen = null; continue; }
    if (!offen) aus.push((offen = []));
    offen.push([i, reihe[i]]);
  }
  return aus;
}

// runde Achsenwerte von 0 bis knapp über das Maximum (höchstens fünf Schritte)
export function stufen(max, ganz = false) {
  const ziel = (max > 0 ? max : 1) / 5;
  const zehner = 10 ** Math.floor(Math.log10(ziel));
  let schritt = [1, 2, 5, 10].find((f) => f * zehner >= ziel) * zehner;
  if (ganz) schritt = Math.max(1, Math.ceil(schritt));
  const aus = [0];
  do { aus.push(Number((aus.at(-1) + schritt).toPrecision(12))); } while (aus.at(-1) < max);
  return aus;
}

// Farbe gehört zur Person, nicht zum Platz: feste Reihenfolge. Wer dabei leer ausgeht, bekommt in einer Auswahl
// eine Farbe, die dort gerade niemand trägt.
export function farben(reihenfolge, auswahl) {
  const aus = new Map(reihenfolge.map((id, i) => [id, PALETTE[i] ?? GRAU]));
  if (auswahl) {
    const belegt = new Set(auswahl.map((id) => aus.get(id)));
    const frei = PALETTE.filter((f) => !belegt.has(f));
    for (const id of auswahl) if (aus.get(id) === GRAU && frei.length) aus.set(id, frei.shift());
  }
  return aus;
}

export function filtereEreignisse(ereignisse, { spieler, arten, von, bis }) {
  return ereignisse.filter((e) => e.tag >= von && e.tag <= bis
    && (!arten || arten.includes(e.art))
    && (!spieler || e.uuids.some((u) => spieler.includes(u))));
}

// Team-Schnellfilter: je Team die Mitglieder, die in den Daten vorkommen
export function teamFilter(teams, bekannte) {
  const da = new Set(bekannte);
  return (teams?.liste ?? [])
    .map((t) => ({ kuerzel: t.kuerzel, name: t.name, ids: (t.konten ?? []).filter((u) => da.has(u)) }))
    .filter((t) => t.ids.length);
}
export const istTeam = (wahl, ids) => Boolean(wahl) && wahl.length === ids.length && ids.every((u) => wahl.includes(u));

