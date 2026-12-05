// Werte, die die Seite selbst aus den Spielwerten rechnet (rückwirkend, ohne neue Daten).

export const ERHALTEN = 'server:diamanten_erhalten';

// Aufgesammelt minus selbst weggeworfen: Glück zählt mit, Wegwerfen-und-Aufheben nicht.
export const erhalteneDiamanten = (w) => Math.max(0, (w['picked_up:diamond'] ?? 0) - (w['dropped:diamond'] ?? 0));

export function ergaenze(daten) {
  daten.namen[ERHALTEN] = 'Diamanten erhalten';
  for (const s of daten.spieler) {
    const n = erhalteneDiamanten(s.werte);
    if (n > 0) s.werte[ERHALTEN] = n;
  }
  return daten;
}
