// Sichtbarkeit: welche Spieler ausgeblendet sind. Quelle: Datei oder URL mit { "ausgeblendet": ["uuid", …] }.
// Ist nie ein Stand geladen worden, ist niemand sichtbar (sicherer Ausgangszustand).
// Zusätzlich möglich: die Liste vom Community-Bot (Knopf „Statistik: ausblenden“); beide Listen gelten zusammen.
import { readFile } from 'node:fs/promises';

export const normUuid = (u) => {
  const s = String(u ?? '').toLowerCase().replace(/-/g, '');
  return /^[0-9a-f]{32}$/.test(s)
    ? `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`
    : null;
};

export function parseSichtbarkeit(text) {
  const j = JSON.parse(text);
  if (!j || !Array.isArray(j.ausgeblendet)) throw new Error('„ausgeblendet“ fehlt');
  return new Set(j.ausgeblendet.map(normUuid).filter(Boolean));
}

// Fern-Einrichtung: Datei mit { "url": …, "schluessel": … } (Liste des Discord-Knopfs im Community-Bot).
// Fehlt die Datei, ist nichts eingerichtet. Fehlermeldungen enthalten nie den Inhalt (Schlüssel).
async function leseFern(datei) {
  let text;
  try { text = await readFile(datei, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  try {
    const { url, schluessel } = JSON.parse(text);
    if (/^https?:\/\//i.test(url) && typeof schluessel === 'string' && schluessel) return { url, schluessel };
  } catch { /* unten gemeldet */ }
  throw new Error('Fern-Einrichtung der Sichtbarkeit ist ungültig');
}

async function holeMitSchluessel(url, schluessel) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${schluessel}` }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`Sichtbarkeit vom Bot: HTTP ${r.status}`);
  return r.text();
}

export class Sichtbarkeit {
  constructor(quelle, { maxAlterMs = 10_000, holeUrl = (u) => fetch(u, { signal: AbortSignal.timeout(5000) }).then((r) => r.text()), fern = null, holeFern = holeMitSchluessel } = {}) {
    this.quelle = quelle ?? null;
    this.maxAlterMs = maxAlterMs;
    this.holeUrl = holeUrl;
    this.fern = fern;
    this.holeFern = holeFern;
    this.lokal = null; // letzter Stand je Quelle
    this.vomBot = null;
    this.fernEingerichtet = false;
    this.ausgeblendet = null; // null = noch kein vollständiger Stand
    this.geladen = 0;
  }

  // true: der Bot-Abruf ist eingerichtet, hat aber noch nie geklappt
  get wartetAufFern() {
    return this.fernEingerichtet && this.vomBot === null;
  }

  // Lädt neu, wenn der Stand älter als maxAlterMs ist. Fehler behalten den letzten Stand der betroffenen Quelle.
  async lade(jetzt = Date.now()) {
    if (!this.quelle || jetzt - this.geladen < this.maxAlterMs) return;
    this.geladen = jetzt;
    try {
      const text = /^https?:\/\//i.test(this.quelle) ? await this.holeUrl(this.quelle) : await readFile(this.quelle, 'utf8');
      this.lokal = parseSichtbarkeit(text);
    } catch (e) {
      this.letzterFehler = e;
    }
    if (this.fern) {
      try {
        const ziel = await leseFern(this.fern);
        this.fernEingerichtet = ziel !== null;
        this.vomBot = ziel ? parseSichtbarkeit(await this.holeFern(ziel.url, ziel.schluessel)) : null;
      } catch (e) {
        this.fernEingerichtet = true;
        this.letzterFehler = e;
      }
    }
    this.ausgeblendet = this.lokal === null || this.wartetAufFern ? null : new Set([...this.lokal, ...(this.vomBot ?? [])]);
  }

  istSichtbar(uuid) {
    const u = normUuid(uuid);
    if (!u || this.ausgeblendet === null) return false;
    return !this.ausgeblendet.has(u);
  }
}
