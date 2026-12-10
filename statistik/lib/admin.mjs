// Daten für den Admin-Bereich: Server-Leistung, Neustarts, Anti-Cheat-Meldungen, Learnings.
// Alles nur lesend. Diese Daten stehen im Paket getrennt (paket.admin) und gehen nur an das Admin-Konto.
import { readdirSync, readFileSync, existsSync, copyFileSync, rmSync, mkdtempSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { berlinDatum, addiereTage, isoBerlin } from './zeit.mjs';
import { normUuid } from './sichtbarkeit.mjs';

const TAGE_ANTICHEAT = 14;
const runde = (n) => Math.round(n * 10) / 10;

// ---------- Leistung (CSV von mc-last, eine Zeile je Minute) ----------

const csvCache = new Map(); // Datei → { sig, stunden }; alte Tage ändern sich nicht

function stundenEinerDatei(text) {
  const [kopf, ...zeilen] = text.split(/\r?\n/);
  const spalte = Object.fromEntries(kopf.split(',').map((n, i) => [n, i]));
  const je = new Map();
  for (const zeile of zeilen) {
    const f = zeile.split(',');
    if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(f[spalte.zeit] ?? '')) continue;
    const stunde = f[spalte.zeit].slice(0, 13);
    if (!je.has(stunde)) je.set(stunde, { spieler: [], tps: [], mspt: [], ram: [] });
    const s = je.get(stunde);
    for (const [ziel, name] of [['spieler', 'spieler'], ['tps', 'tps_1m'], ['mspt', 'mspt_1m'], ['ram', 'ram_prozent']]) {
      const roh = f[spalte[name]];
      if (roh !== undefined && roh !== '' && Number.isFinite(Number(roh))) s[ziel].push(Number(roh));
    }
  }
  const mittel = (w) => runde(w.reduce((a, b) => a + b, 0) / w.length);
  return [...je].map(([stunde, s]) => ({
    stunde,
    spieler: s.spieler.length ? Math.max(...s.spieler) : null,
    tps: s.tps.length ? runde(Math.min(...s.tps)) : null,
    mspt: s.mspt.length ? mittel(s.mspt) : null,
    ram: s.ram.length ? mittel(s.ram) : null,
  }));
}

export function leseStunden(ordner) {
  if (!existsSync(ordner)) return [];
  return readdirSync(ordner).filter((f) => /^\d{4}-\d\d-\d\d\.csv$/.test(f)).sort().flatMap((f) => {
    try {
      const text = readFileSync(join(ordner, f), 'utf8');
      const k = join(ordner, f);
      let e = csvCache.get(k);
      if (!e || e.laenge !== text.length) csvCache.set(k, (e = { laenge: text.length, stunden: stundenEinerDatei(text) }));
      return e.stunden;
    } catch { return []; }
  });
}

// ---------- GrimAC (SQLite, läuft im WAL-Betrieb) ----------

const alsUuid = (b) => normUuid(Buffer.from(b).toString('hex'));

// Der Ordner ist nur lesend eingebunden, deshalb wird eine Kopie samt WAL geöffnet. null = nicht lesbar.
export function leseGrim(pfad, tmpOrdner) {
  if (!existsSync(pfad)) return null;
  let ordner = null;
  let db = null;
  try {
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
    ordner = mkdtempSync(join(tmpOrdner, 'grim-'));
    const kopie = join(ordner, 'g.db');
    copyFileSync(pfad, kopie);
    if (existsSync(`${pfad}-wal`)) copyFileSync(`${pfad}-wal`, `${kopie}-wal`);
    db = new DatabaseSync(kopie);
    const meldungen = db.prepare(`SELECT v.player_uuid AS uuid, p.current_name AS name, c.display AS pruefung, v.occurred_at AS zeit
      FROM grim_violations v LEFT JOIN grim_players p ON p.uuid = v.player_uuid LEFT JOIN grim_checks c ON c.check_id = v.check_id`).all()
      .map((r) => ({ uuid: alsUuid(r.uuid), name: r.name, pruefung: r.pruefung ?? 'Unbekannt', zeit: Number(r.zeit) }));
    const starts = db.prepare('SELECT started_at AS zeit, server_version AS server, grim_version AS grim FROM server_startups ORDER BY started_at').all()
      .map((r) => ({ zeit: Number(r.zeit), server: r.server, grim: r.grim }));
    return { meldungen, starts };
  } catch {
    return null; // gerade beim Schreiben kopiert o. Ä.: der nächste Lauf versucht es wieder
  } finally {
    try { db?.close(); } catch { /* schon zu */ }
    if (ordner) rmSync(ordner, { recursive: true, force: true });
  }
}

const absteigend = (m) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const zaehle = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);

export function baueAntiCheat(meldungen, { jetzt, sichtbar }) {
  const heute = berlinDatum(jetzt);
  const tage = Array.from({ length: TAGE_ANTICHEAT }, (_, i) => addiereTage(heute, i - TAGE_ANTICHEAT + 1));
  const spieler = new Map();
  const pruefungen = new Map();
  for (const m of meldungen) {
    const tag = berlinDatum(m.zeit);
    if (tag < tage[0] || tag > heute) continue;
    // Ausgeblendete bleiben auch hier ohne Namen
    const offen = m.uuid && sichtbar(m.uuid);
    const k = offen ? m.uuid : 'verborgen';
    if (!spieler.has(k)) spieler.set(k, { name: offen ? m.name ?? 'Unbekannt' : 'Ausgeblendete', gesamt: 0, jeTag: {}, arten: new Map() });
    const s = spieler.get(k);
    s.gesamt++;
    s.jeTag[tag] = (s.jeTag[tag] ?? 0) + 1;
    zaehle(s.arten, m.pruefung);
    if (!pruefungen.has(m.pruefung)) pruefungen.set(m.pruefung, { anzahl: 0, wer: new Set() });
    pruefungen.get(m.pruefung).anzahl++;
    pruefungen.get(m.pruefung).wer.add(k);
  }
  return {
    tage,
    spieler: [...spieler.values()].sort((a, b) => b.gesamt - a.gesamt).map(({ arten, ...s }) => ({ ...s, pruefungen: absteigend(arten) })),
    pruefungen: [...pruefungen].map(([name, p]) => ({ name, anzahl: p.anzahl, spieler: p.wer.size })).sort((a, b) => b.anzahl - a.anzahl),
  };
}

export function baueNeustarts(starts) {
  return starts.map((s, i) => {
    const davor = starts[i - 1];
    const neu = [];
    if (davor && s.server !== davor.server) neu.push(`Server ${String(s.server).split(' (')[0]}`);
    if (davor && s.grim !== davor.grim) neu.push(`GrimAC ${s.grim}`);
    const iso = isoBerlin(s.zeit);
    return { stunde: `${iso.slice(0, 10)} ${iso.slice(11, 13)}`, zeit: iso, update: neu.length ? neu.join(', ') : null };
  });
}

// ---------- Learnings (gepflegte Datei im Repo) ----------

export function parseLearnings(text) {
  const aus = [];
  let e = null;
  for (const zeile of text.split(/\r?\n/)) {
    const kopf = /^## (\d{4}-\d\d-\d\d) · (.+)$/.exec(zeile);
    if (kopf) { aus.push((e = { datum: kopf[1], titel: kopf[2].trim(), was: null, ursache: null, loesung: null })); continue; }
    const feld = e && /^- (Was|Ursache|Lösung): (.+)$/.exec(zeile);
    if (feld) e[{ Was: 'was', Ursache: 'ursache', Lösung: 'loesung' }[feld[1]]] = feld[2].trim();
  }
  return aus.sort((a, b) => b.datum.localeCompare(a.datum));
}

// ---------- Welt-Sicherungen (restic) ----------

// Die Stände selbst sind verschlüsselt und werden nicht geöffnet: Jede Datei ist ein gelungener Lauf, ihr Datum die Zeit.
export function leseSicherungen(ordner, probeDatei, jetzt) {
  let zeiten;
  try {
    zeiten = readdirSync(ordner).map((f) => statSync(join(ordner, f)).mtimeMs).sort((a, b) => a - b);
  } catch { return null; }
  if (!zeiten.length) return null;
  let wiederherstellung = null;
  try {
    const p = JSON.parse(readFileSync(probeDatei, 'utf8'));
    wiederherstellung = { zeit: isoBerlin(p.zeit * 1000), ok: p.ok === true, text: String(p.text ?? '') };
  } catch { /* noch nie geprüft */ }
  return {
    letzte: isoBerlin(zeiten.at(-1)), aelteste: isoBerlin(zeiten[0]), anzahl: zeiten.length,
    in24h: zeiten.filter((z) => jetzt - z < 24 * 3600 * 1000).length, wiederherstellung,
  };
}

// ---------- Alles zusammen, wie es der Export schickt ----------

const GRIM_ABSTAND_MS = 10 * 60 * 1000; // die Datenbank nicht jede Minute kopieren

export function erzeugeAdminDaten({ instanz, archiv, learnings, tmp, sicherungen, restoreTest, sichtbar, jetzt = () => Date.now() }) {
  let grim = null;
  let gelesen = 0;
  return () => {
    const nun = jetzt();
    if (!grim || nun - gelesen >= GRIM_ABSTAND_MS) {
      grim = leseGrim(join(instanz, 'plugins', 'GrimAC', 'data', 'history.v1.db'), tmp) ?? grim;
      gelesen = nun;
    }
    let text = '';
    try { text = readFileSync(learnings, 'utf8'); } catch { /* Datei fehlt */ }
    return {
      stand: isoBerlin(nun),
      leistung: archiv ? leseStunden(join(archiv, 'last')) : [],
      neustarts: grim ? baueNeustarts(grim.starts) : [],
      antiCheat: grim ? baueAntiCheat(grim.meldungen, { jetzt: nun, sichtbar }) : null,
      sicherungen: sicherungen ? leseSicherungen(sicherungen, restoreTest, nun) : null,
      learnings: parseLearnings(text),
    };
  };
}

