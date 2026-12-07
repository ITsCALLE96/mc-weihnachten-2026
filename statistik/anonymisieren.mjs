#!/usr/bin/env node
// Anonymisierung im Statistik-Archiv (07.12.): Wer ausgeblendet ist, dessen UUID wird durch eine Zufalls-ID ersetzt,
// in Dateinamen, Tagesschnappschüssen, Logs und Chronik. Die Zuordnung wird nirgends gespeichert, ist also endgültig.
// Läuft täglich nach Schnappschuss und Chronik; was neu ins Archiv kommt, bekommt eine neue Zufalls-ID.
// Rührt weder Server noch Welt an.
//
// node anonymisieren.mjs --archiv <ordner> --sichtbarkeit <datei> [--sichtbarkeit-fern <datei>] --altfaelle <datei>
//                        [--instanz <smp, nur usercache>] [--koepfe <ordner>] [--trocken] [--trotzdem]
// node anonymisieren.mjs --altfaelle-anlegen <ISO-Stichtag> --sichtbarkeit <datei> [--sichtbarkeit-fern <datei>] --altfaelle <datei>
import { readdirSync, readFileSync, writeFileSync, renameSync, rmSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Sichtbarkeit, normUuid, istAnonym, neueAnonymId } from './lib/sichtbarkeit.mjs';
import { leseTar, schreibeTar } from './lib/seasons.mjs';

const TAR = /\.tar\.gz(\.vorher-\d+)?$/;
const UUID_ZEILE = /UUID of player ([A-Za-z0-9_.]{2,24}) is ([0-9a-fA-F-]{32,36})/g;
const NAMEN_ZEILE = /^\s+['"]?([0-9a-fA-F-]{36})['"]?:[ \t]+(?!\d+\s*$)['"]?([A-Za-z0-9_.]{3,24})['"]?[ \t]*$/gm;
const maskiere = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function ladeSicht({ sichtbarkeit, sichtbarkeitFern = null, holeFern, altfaelle = null }) {
  const s = new Sichtbarkeit(sichtbarkeit, { maxAlterMs: 0, fern: sichtbarkeitFern, holeFern, altfaelle });
  await s.lade();
  if (s.ausgeblendet === null) throw new Error(`Sichtbarkeit nicht lesbar: ${s.letzterFehler?.message ?? sichtbarkeit}`);
  return s;
}

export async function legeAltfaelleAn({ bis, ...opt }) {
  if (existsSync(opt.altfaelle)) throw new Error('Altfall-Liste gibt es schon, sie wird nie überschrieben');
  if (!Number.isFinite(Date.parse(bis))) throw new Error('Stichtag ist kein Datum');
  const s = await ladeSicht({ ...opt, altfaelle: null });
  const uuids = [...s.ausgeblendet].sort();
  writeFileSync(opt.altfaelle, JSON.stringify({ bis, uuids }), { mode: 0o600, flag: 'wx' });
  return uuids.length;
}

// Alle Dateien des Archivs mit Art und Inhalt (latin1: jedes Byte bleibt, wie es ist)
function leseArchiv(archiv) {
  const aus = [];
  for (const d of readdirSync(archiv, { recursive: true, withFileTypes: true })) {
    if (!d.isFile() || /\.(neu|tmp)$/.test(d.name)) continue;
    const pfad = join(d.parentPath, d.name);
    if (TAR.test(d.name)) {
      aus.push({ pfad, art: 'tar', teile: [...leseTar(gunzipSync(readFileSync(pfad)))].map(([name, inhalt]) => ({ name, text: inhalt.toString('latin1') })) });
    } else if (d.name === 'chronik.json') {
      aus.push({ pfad, art: 'chronik', daten: JSON.parse(readFileSync(pfad, 'utf8')) });
    } else if (d.name.endsWith('.gz')) {
      aus.push({ pfad, art: 'gz', text: gunzipSync(readFileSync(pfad)).toString('latin1') });
    } else {
      aus.push({ pfad, art: 'text', text: readFileSync(pfad).toString('latin1') });
    }
  }
  return aus;
}

// Wer steht im Archiv, und unter welchen Namen?
function sammle(dateien, instanz) {
  const namen = new Map(); // uuid → Set Namen
  const bekannt = new Set(); // UUIDs mit Statistikdatei
  const merke = (uuid, name) => {
    const u = normUuid(uuid);
    if (!u || istAnonym(u) || typeof name !== 'string' || name.length < 3) return;
    if (!namen.has(u)) namen.set(u, new Set());
    namen.get(u).add(name);
  };
  const usercache = (text) => {
    try { for (const e of JSON.parse(text)) merke(e?.uuid, e?.name); } catch { /* kaputt: kommt über die Logs */ }
  };
  const logText = (text) => { for (const [, name, uuid] of text.matchAll(UUID_ZEILE)) merke(uuid, name); };
  if (instanz && existsSync(join(instanz, 'usercache.json'))) usercache(readFileSync(join(instanz, 'usercache.json'), 'latin1'));
  for (const d of dateien) {
    if (d.art === 'chronik') for (const e of d.daten.eintraege ?? []) merke(e.uuid, e.name);
    else if (d.art !== 'tar') logText(d.text);
    else {
      for (const t of d.teile) {
        const m = /(?:^|\/)stats\/([0-9a-fA-F-]{36})\.json$/.exec(t.name);
        if (m && normUuid(m[1])) bekannt.add(normUuid(m[1]));
        if (basename(t.name) === 'usercache.json') usercache(t.text);
        if (basename(t.name) === 'mission-stand.yml') for (const [, uuid, name] of t.text.matchAll(NAMEN_ZEILE)) merke(uuid, name);
      }
    }
  }
  return { namen, bekannt };
}

// Ersetzer für einen Lauf: je Spieler genau eine neue Zufalls-ID, erst vergeben, wenn wirklich etwas zu ersetzen ist
function erzeugeErsetzer(ziele, namen) {
  const neu = new Map(); // echte uuid → { id, name }
  const fuer = (u) => {
    if (!neu.has(u)) {
      const id = neueAnonymId();
      neu.set(u, { id, name: `anon_${id.slice(-8)}` });
    }
    return neu.get(u);
  };
  // Namen, die auch jemandem gehören, der nicht betroffen ist, bleiben (z. B. Java- und Bedrock-Konto mit gleichem Namen)
  const fremd = new Set([...namen].filter(([u]) => !ziele.has(u)).flatMap(([, n]) => [...n].map((x) => x.toLowerCase())));
  const nameZu = new Map(); // Name klein → echte uuid
  for (const u of ziele) {
    for (const n of namen.get(u) ?? []) {
      for (const form of [n, ...(n.startsWith('.') ? [n.slice(1)] : [])]) {
        if (form.length >= 3 && !fremd.has(form.toLowerCase())) nameZu.set(form.toLowerCase(), u);
      }
    }
  }
  const uuidMuster = ziele.size ? new RegExp([...ziele].flatMap((u) => [u, u.replaceAll('-', '')]).join('|'), 'gi') : null;
  const nameMuster = nameZu.size
    ? new RegExp(`(?<![A-Za-z0-9_.])(?:${[...nameZu.keys()].sort((a, b) => b.length - a.length).map(maskiere).join('|')})(?![A-Za-z0-9_])`, 'gi')
    : null;
  return {
    neu,
    fuer,
    uuids: (s) => (uuidMuster ? s.replace(uuidMuster, (m) => {
      const { id } = fuer(normUuid(m));
      return m.includes('-') ? id : id.replaceAll('-', '');
    }) : s),
    namen: (s) => (nameMuster ? s.replace(nameMuster, (m) => fuer(nameZu.get(m.toLowerCase())).name) : s),
    ziel: (u) => (ziele.has(normUuid(u)) ? fuer(normUuid(u)) : null),
  };
}

// Inhalt eines Eintrags im Schnappschuss. Namen werden nur dort ersetzt, wo welche stehen: ein Spielername wie ein
// Blockname darf die Statistikdateien nicht verändern.
function schnappschussTeil({ name, text }, e) {
  let neu = e.uuids(text);
  const datei = basename(name);
  if (datei === 'usercache.json') neu = e.namen(neu);
  if (datei === 'mission-stand.yml') {
    const anon = new Map([...e.neu.values()].map((v) => [v.id, v.name]));
    neu = neu.replace(/^(\s+['"]?(ffffffff-ffff-[0-9a-f-]{22})['"]?:[ \t]+)(?!\d+\s*$)\S.*$/gm, (zeile, anfang, id) => (anon.has(id) ? `${anfang}${anon.get(id)}` : zeile));
  }
  return { name: e.uuids(name), text: neu };
}

// Neuer Inhalt der Datei als Bytes, oder null, wenn nichts zu ändern ist
function ersetze(d, e) {
  if (d.art === 'tar') {
    const teile = d.teile.map((t) => schnappschussTeil(t, e));
    if (teile.every((t, i) => t.name === d.teile[i].name && t.text === d.teile[i].text)) return null;
    if (teile.some((t) => Buffer.byteLength(t.name) > 100)) throw new Error(`Name im Schnappschuss zu lang: ${basename(d.pfad)}`);
    return gzipSync(schreibeTar(teile.map((t) => ({ pfad: t.name, inhalt: Buffer.from(t.text, 'latin1') }))));
  }
  if (d.art === 'chronik') {
    let geaendert = false;
    for (const x of d.daten.eintraege ?? []) {
      const z = x.uuid ? e.ziel(x.uuid) : null;
      if (!z) continue;
      x.uuid = z.id;
      x.name = null;
      geaendert = true;
    }
    return geaendert ? Buffer.from(JSON.stringify(d.daten, null, 2)) : null;
  }
  const log = /\.log(\.gz)?$/.test(d.pfad);
  let neu = e.uuids(d.text);
  if (log) neu = e.namen(neu);
  if (neu === d.text) return null;
  const bytes = Buffer.from(neu, 'latin1');
  return d.art === 'gz' ? gzipSync(bytes) : bytes;
}

export async function anonymisiere({ archiv, instanz = null, koepfe = null, jetzt = Date.now(), trocken = false, trotzdem = false, ...opt }) {
  const s = await ladeSicht(opt);
  if (s.altfaelle === null) throw new Error(`Altfall-Liste nicht lesbar: ${s.letzterFehler?.message ?? 'nicht angegeben'}`);
  // betroffen ist, wer ausgeblendet ist und schon unter die neue Regel fällt
  const ziele = new Set([...s.ausgeblendet].filter((u) => s.zaehltMit(u, jetzt)));
  const dateien = leseArchiv(archiv);
  const { namen, bekannt } = sammle(dateien, instanz);
  const treffer = [...ziele].filter((u) => bekannt.has(u)).length;
  // endgültige Änderung: bei einer kaputten Liste lieber nichts tun
  if (!trotzdem && treffer > 3 && treffer * 2 > bekannt.size) {
    throw new Error(`Abbruch: ${treffer} von ${bekannt.size} Spielern wären betroffen, mehr als die Hälfte (--trotzdem, wenn das stimmt)`);
  }
  const e = erzeugeErsetzer(ziele, namen);
  // erst alles berechnen, dann schreiben
  const neu = dateien.map((d) => [d.pfad, ersetze(d, e)]).filter(([, bytes]) => bytes !== null);
  if (!trocken) {
    for (const [pfad, bytes] of neu) {
      writeFileSync(`${pfad}.neu`, bytes);
      renameSync(`${pfad}.neu`, pfad);
    }
    if (koepfe) for (const u of ziele) rmSync(join(koepfe, `${u}.png`), { force: true });
  }
  return { spieler: e.neu.size, dateien: neu.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opt = {};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    const name = a[i].replace(/^--/, '').replace(/-(\w)/g, (_, c) => c.toUpperCase());
    if (name === 'trocken' || name === 'trotzdem') opt[name] = true;
    else opt[name] = a[++i];
  }
  if (!opt.sichtbarkeit || !opt.altfaelle || !(opt.altfaelleAnlegen || opt.archiv)) {
    console.error('Aufruf: node anonymisieren.mjs --archiv <ordner> --sichtbarkeit <datei> --altfaelle <datei> [--trocken]');
    process.exit(2);
  }
  // nie Namen oder UUIDs ausgeben, nur Zahlen
  try {
    if (opt.altfaelleAnlegen) {
      const n = await legeAltfaelleAn({ ...opt, bis: opt.altfaelleAnlegen });
      console.log(`Altfall-Liste angelegt: ${n} schon vorher ausgeblendet, neue Regel für sie ab ${opt.altfaelleAnlegen}`);
    } else {
      const r = await anonymisiere(opt);
      console.log(`${new Date().toISOString()} ${opt.trocken ? 'Probelauf: ' : ''}${r.spieler} Spieler anonymisiert, ${r.dateien} Dateien geändert`);
    }
  } catch (e) {
    console.error(`${new Date().toISOString()} Fehler: ${e.message}`);
    process.exit(1);
  }
}
