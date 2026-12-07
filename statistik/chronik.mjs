#!/usr/bin/env node
// Dauerhafte Event-Chronik (07.12.): Phasen, Missionsstufen und „Erste“ in <season>/chronik.json.
// Quellen: Logs (Archiv + SMP), Fortschrittsdateien der Welt, mission-stand.yml, usercache. Liest nur, schreibt nur die Chronik.
// Was einmal drinsteht, bleibt unverändert (auch wenn Quellen verschwinden oder die Zuordnung später anonymisiert wird).
//
// node chronik.mjs --smp <instanz> --season <archiv>/<season> [--ausgabe <datei>]
import { readdirSync, readFileSync, writeFileSync, renameSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parseZeile, zaehleTagwechsel, logDatumAusDateiname } from './lib/log.mjs';
import { ausBerlin, berlinDatum, isoBerlin, addiereTage } from './lib/zeit.mjs';

const ERSTE = {
  'story/smelt_iron': 'Erstes Eisen',
  'story/mine_diamond': 'Erster Diamant',
  'story/enchant_item': 'Erste Verzauberung',
  'story/enter_the_nether': 'Zum ersten Mal im Nether',
  'nether/obtain_blaze_rod': 'Erste Lohenrute',
  'nether/obtain_ancient_debris': 'Erster antiker Schrott',
  'nether/netherite_armor': 'Erste volle Netheritrüstung',
  'nether/summon_wither': 'Erster beschworener Wither',
  'nether/create_beacon': 'Erstes Leuchtfeuer',
  'story/follow_ender_eye': 'Erste gefundene Festung',
  'story/enter_the_end': 'Zum ersten Mal im End',
  'end/kill_dragon': 'Erster Drachensieg',
  'end/find_end_city': 'Erste Endstadt',
  'end/elytra': 'Erste echte Elytra',
  'adventure/totem_of_undying': 'Erstes Totem im Einsatz',
  'adventure/hero_of_the_village': 'Erster Held des Dorfes',
};

// Nur Zeilen unseres Plugins, am Zeilenanfang: Chat kann sie nicht nachmachen
const MUSTER = [
  [/^\[Serverwahl\] Eröffnung: /, () => ({ schluessel: 'phase:start', art: 'phase', text: 'Das Event ist eröffnet' })],
  [/^\[Serverwahl\] Termin nether: /, () => ({ schluessel: 'phase:nether', art: 'phase', text: 'Der Nether ist offen' })],
  [/^\[Serverwahl\] Termin end: /, () => ({ schluessel: 'phase:end', art: 'phase', text: 'Das End ist offen' })],
  [/^\[Serverwahl\] Mission: Stufe (\d+) geschafft$/, (m) => ({ schluessel: `mission:stufe-${m[1]}`, art: 'mission', stufe: Number(m[1]), text: `Weihnachtsinsel: Stufe ${m[1]} geschafft` })],
];

function ausLogs(ordner) {
  const aus = [];
  for (const o of ordner.filter((p) => existsSync(p))) {
    for (const f of readdirSync(o).sort()) {
      const datum = logDatumAusDateiname(f);
      const pfad = join(o, f);
      let text;
      if (datum && f.endsWith('.gz')) text = gunzipSync(readFileSync(pfad)).toString('utf8');
      else if (f === 'latest.log') text = readFileSync(pfad, 'utf8');
      else continue;
      const zeilen = text.split('\n');
      let tag = datum ?? addiereTage(berlinDatum(statSync(pfad).mtimeMs), -zaehleTagwechsel(zeilen));
      let letzt = null;
      for (const zeile of zeilen) {
        const p = parseZeile(zeile);
        if (!p) continue;
        if (letzt !== null && p.sek < letzt - 43200) tag = addiereTage(tag, 1);
        letzt = p.sek;
        if (p.ebene !== 'INFO') continue;
        for (const [muster, baue] of MUSTER) {
          const m = muster.exec(p.text);
          if (m) aus.push({ zeit: ausBerlin(tag, Math.floor(p.sek / 3600), Math.floor((p.sek % 3600) / 60), p.sek % 60), ...baue(m) });
        }
      }
    }
  }
  return aus;
}

// summe.<stufe>.<gegenstand>: Zahl → Map stufe → Gesamtzahl
function spendenJeStufe(datei) {
  const aus = new Map();
  if (!existsSync(datei)) return aus;
  let drin = false;
  let stufe = null;
  for (const zeile of readFileSync(datei, 'utf8').split(/\r?\n/)) {
    if (/^\S/.test(zeile)) { drin = /^summe:\s*$/.test(zeile); continue; }
    if (!drin) continue;
    const s = /^ {2}['"]?(\d+)['"]?:\s*$/.exec(zeile);
    if (s) { stufe = Number(s[1]); continue; }
    const w = /^ {4}.+:\s*(\d+)\s*$/.exec(zeile);
    if (w && stufe !== null) aus.set(stufe, (aus.get(stufe) ?? 0) + Number(w[1]));
  }
  return aus;
}

// „2026-11-29 17:18:16 +0100“
const fortschrittsZeit = (t) => Date.parse(t.replace(' ', 'T').replace(/ ([+-]\d\d)(\d\d)$/, '$1:$2'));

function ersteAus(smp, ab) {
  const ordner = join(smp, 'world', 'players', 'advancements');
  if (!existsSync(ordner)) return [];
  let namen = [];
  try { namen = JSON.parse(readFileSync(join(smp, 'usercache.json'), 'utf8')); } catch { /* ohne Namen */ }
  const name = new Map(namen.map((n) => [n.uuid, n.name]));
  const beste = new Map();
  for (const f of readdirSync(ordner).sort()) {
    if (!f.endsWith('.json')) continue;
    let daten;
    try { daten = JSON.parse(readFileSync(join(ordner, f), 'utf8')); } catch { continue; }
    const uuid = f.slice(0, -5);
    for (const [kennung, text] of Object.entries(ERSTE)) {
      const a = daten[`minecraft:${kennung}`];
      if (!a?.done) continue;
      const zeit = Math.max(...Object.values(a.criteria ?? {}).map(fortschrittsZeit));
      if (!Number.isFinite(zeit) || zeit < ab) continue;
      const bisher = beste.get(kennung);
      if (!bisher || zeit < bisher.zeit) beste.set(kennung, { zeit, schluessel: `erster:${kennung}`, art: 'erster', text, uuid, name: name.get(uuid) ?? null });
    }
  }
  return [...beste.values()];
}

export function schreibeChronik({ smp, season, ausgabe = join(season, 'chronik.json'), jetzt = Date.now() }) {
  // kaputte Datei: Fehler werfen, nie überschreiben
  const alt = existsSync(ausgabe) ? JSON.parse(readFileSync(ausgabe, 'utf8')).eintraege : [];
  if (!Array.isArray(alt)) throw new Error('Chronik ohne „eintraege“, nichts geschrieben');
  const eintraege = new Map(alt.map((e) => [e.schluessel, e]));
  const fruehste = new Map();
  for (const e of ausLogs([join(season, 'logs', 'paper'), join(smp, 'logs')])) {
    const bisher = fruehste.get(e.schluessel);
    if (!bisher || e.zeit < bisher.zeit) fruehste.set(e.schluessel, e);
  }
  const summen = spendenJeStufe(join(smp, 'plugins', 'Serverwahl', 'mission-stand.yml'));
  const neu = (e) => {
    const { stufe, zeit, ...rest } = e;
    eintraege.set(e.schluessel, { ...rest, zeit: isoBerlin(zeit), ...(stufe && summen.has(stufe) ? { summe: summen.get(stufe) } : {}) });
  };
  for (const e of fruehste.values()) if (!eintraege.has(e.schluessel)) neu(e);
  // Erste zählen erst ab der Eröffnung; was davor war, waren Aufbau-Tests
  const start = eintraege.get('phase:start');
  if (start) {
    for (const e of ersteAus(smp, Date.parse(start.zeit))) {
      const bisher = eintraege.get(e.schluessel);
      if (!bisher || e.zeit < Date.parse(bisher.zeit)) neu(e);
    }
  }
  const liste = [...eintraege.values()].sort((a, b) => Date.parse(a.zeit) - Date.parse(b.zeit));
  writeFileSync(`${ausgabe}.tmp`, JSON.stringify({ stand: isoBerlin(jetzt), eintraege: liste }, null, 2));
  renameSync(`${ausgabe}.tmp`, ausgabe);
  return liste;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = {};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i += 2) opt[a[i].replace(/^--/, '')] = a[i + 1];
  if (!opt.smp || !opt.season) {
    console.error('Aufruf: node chronik.mjs --smp <instanz> --season <archiv>/<season> [--ausgabe <datei>]');
    process.exit(2);
  }
  const liste = schreibeChronik(opt);
  const je = liste.reduce((n, e) => n.set(e.art, (n.get(e.art) ?? 0) + 1), new Map());
  console.log(`Chronik: ${liste.length} Einträge (${[...je].map(([k, v]) => `${k} ${v}`).join(', ')})`);
}
