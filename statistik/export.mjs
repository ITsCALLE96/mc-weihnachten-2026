#!/usr/bin/env node
// Statischer Export für die Statistik-Website: ein Paket mit Auswertung, Spielerköpfen und Zugangsliste.
// Läuft auf VM200 (liest nur) und schickt das Paket an den Anmeldedienst im LXC (zugang.mjs).
//
// node export.mjs --instanz <ordner> --archiv <ordner> --sichtbarkeit <datei> --sprache <datei> --whitelist <discord.json> [--sichtbarkeit-fern <datei>] [--altfaelle <datei>] [--clans <luckperms-ordner>] [--learnings <datei> [--tmp <ordner>] [--sicherungen <restic-snapshots> --restore-test <datei>]]
//                 (--ziel http://<lxc>:8081/paket --schluessel-datei <datei> | --ausgabe <datei>) [--cache <ordner>] [--alle <sekunden>]
//
// Gelesen werden nur Statistiken, Fortschritte, usercache, Logs, Tagesschnappschüsse, mission-stand.yml, Live-Werte
// die Discord-Whitelist und aus LuckPerms die Clans/Teams (nur Gruppen und Mitgliedschaft). Mit --learnings zusätzlich
// für den Admin-Bereich (getrennt in paket.admin): Last-Messung, GrimAC-Meldungen und die Zeiten der Welt-Sicherungen.
// Nie homes.yml oder Prism. Ausgeblendete fehlen in allen Anzeigedaten; mit --altfaelle zählen sie anonym in den Summen mit.
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Instanz } from './lib/quellen.mjs';
import { Sichtbarkeit, normUuid } from './lib/sichtbarkeit.mjs';
import { erzeugeKopfSpeicher } from './lib/kopfspeicher.mjs';
import { erzeugeAdminDaten } from './lib/admin.mjs';
import { tmpdir } from 'node:os';
import { baueAchievements } from './lib/achievements.mjs';
import { leseFortschrittDateien } from './lib/zusatz.mjs';

// Discord-Whitelist (serverwahl) → [{ discord, uuid }]; Namen und Gilden bleiben auf VM200
export function leseZugang(datei) {
  const j = JSON.parse(readFileSync(datei, 'utf8'));
  if (!Array.isArray(j?.eintraege)) throw new Error('Whitelist ohne „eintraege“');
  return j.eintraege
    .map((e) => ({ discord: String(e?.discord ?? ''), uuid: normUuid(e?.uuid) }))
    .filter((e) => /^\d{5,25}$/.test(e.discord) && e.uuid);
}

export function erzeugeExport(opt) {
  const sichtbarkeit = new Sichtbarkeit(opt.sichtbarkeit, { maxAlterMs: 0, fern: opt.sichtbarkeitFern, holeFern: opt.holeFern, altfaelle: opt.altfaelle });
  const sprache = opt.sprache ? JSON.parse(readFileSync(opt.sprache, 'utf8')) : { de: {}, en: {} };
  const instanz = new Instanz({
    instanz: opt.instanz, archiv: opt.archiv ?? null, season: opt.season ?? null, sichtbarkeit, sprache, datenAlterMs: 0,
    optionen: { name: opt.name, testmodus: !!opt.testmodus }, clans: opt.clans ?? null,
  });
  const admin = opt.learnings ? erzeugeAdminDaten({
    instanz: opt.instanz, archiv: opt.archiv ?? null, learnings: opt.learnings, tmp: opt.tmp ?? tmpdir(),
    sicherungen: opt.sicherungen ?? null, restoreTest: opt.restoreTest ?? '',
    sichtbar: (u) => sichtbarkeit.istSichtbar(u),
  }) : null;
  const kopf = erzeugeKopfSpeicher({ cache: opt.cache, testmodus: opt.testmodus, holeSkin: opt.holeSkin });

  return {
    async paket() {
      await sichtbarkeit.lade();
      // ohne Stand wäre die Seite leer: lieber gar nichts schicken, die Gegenseite behält den letzten Stand
      if (sichtbarkeit.ausgeblendet === null) throw new Error(`Sichtbarkeit nicht lesbar: ${sichtbarkeit.letzterFehler?.message ?? opt.sichtbarkeit}`);
      const zugang = leseZugang(opt.whitelist);
      // nur zum Zusammenfassen zweier Konten derselben Person
      instanz.personen = new Map(zugang.map((z) => [z.uuid, z.discord]));
      const season = await instanz.daten({ ansicht: 'season' });
      const allzeit = season.server.seasons.length > 1 ? await instanz.daten({ ansicht: 'allzeit' }) : null;
      const koepfe = {};
      const inTeams = season.teams?.liste.flatMap((t) => t.mitglieder) ?? [];
      for (const s of [...season.spieler, ...(allzeit?.spieler ?? []), ...inTeams]) {
        if (!koepfe[s.uuid]) koepfe[s.uuid] = (await kopf(s.uuid)).png.toString('base64');
      }
      // Achievements: nur sichtbare Spieler, nur Vanilla-Fortschritte; ein Fehler hier darf den Export nicht kippen
      let achievements = null;
      try {
        achievements = baueAchievements({ fortschritte: leseFortschrittDateien(instanz.welt), sichtbar: (u) => sichtbarkeit.istSichtbar(u), de: sprache.de ?? {} });
      } catch (e) { console.warn(`Achievements nicht lesbar: ${e.message}`); }
      return { version: 1, erstellt: new Date().toISOString(), season, allzeit, koepfe, zugang, achievements, ...(admin ? { admin: admin() } : {}) };
    },
  };
}

export async function sende(paket, { ziel, schluessel }) {
  const antwort = await fetch(ziel, {
    method: 'PUT', body: JSON.stringify(paket), signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${schluessel}`, 'Content-Type': 'application/json' },
  });
  if (!antwort.ok) throw new Error(`Empfang antwortet mit HTTP ${antwort.status}`);
}

async function einmal(exporter, opt) {
  const paket = await exporter.paket();
  if (opt.ausgabe) {
    writeFileSync(`${opt.ausgabe}.tmp`, JSON.stringify(paket));
    renameSync(`${opt.ausgabe}.tmp`, opt.ausgabe);
  }
  if (opt.ziel) await sende(paket, { ziel: opt.ziel, schluessel: readFileSync(opt.schluesselDatei, 'utf8').trim() });
  return paket;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = {};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--')) continue;
    const name = a[i].slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase());
    if (name === 'testmodus') opt.testmodus = true;
    else opt[name] = a[++i];
  }
  if (!opt.instanz || !opt.sichtbarkeit || !opt.whitelist || !(opt.ziel ? opt.schluesselDatei : opt.ausgabe)) {
    console.error('Aufruf: node export.mjs --instanz <ordner> --sichtbarkeit <datei> --whitelist <datei> (--ziel <url> --schluessel-datei <datei> | --ausgabe <datei>) [--alle <sek>]');
    process.exit(1);
  }
  const exporter = erzeugeExport(opt);
  const pause = Number(opt.alle ?? 0) * 1000;
  let letzter = null;
  do {
    let meldung = 'ok';
    try { await einmal(exporter, opt); } catch (e) { meldung = `Fehler: ${e.message}`; if (!pause) process.exitCode = 1; }
    // nur Wechsel melden (ok ↔ Fehler), sonst läuft das Log voll
    if (meldung !== letzter) console.log(new Date().toISOString(), meldung);
    letzter = meldung;
    if (pause) await new Promise((r) => setTimeout(r, pause));
  } while (pause);
}
