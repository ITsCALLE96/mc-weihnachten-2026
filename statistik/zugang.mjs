#!/usr/bin/env node
// Statistik-Website hinter Discord-Anmeldung. Läuft im eigenen LXC, ohne npm-Abhängigkeiten.
//   Seite:   127.0.0.1:8080, davor Tailscale Funnel (HTTPS)
//   Empfang: <LAN-Adresse>:8081, nur im Heimnetz, nimmt das Paket von export.mjs mit Schlüssel an
// Ohne Anmeldung gibt es nur die Anmeldeseite und die Datenschutz-Seite samt Stil und Schrift. Zugang hat, wessen Discord-ID in der
// Whitelist des Pakets oder in der Zusatzliste steht (bei jeder Anfrage geprüft). Discord-IDs werden nie ausgeliefert.
import http from 'node:http';
import { createHmac, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { extname, join, resolve, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPEN } from './dienst.mjs';
import { normUuid } from './lib/sichtbarkeit.mjs';
import { zaehle, raeume, bericht } from './lib/besuche.mjs';
import { bauwerkeQuelle, marker, KARTEN } from './lib/bauwerke.mjs';
import { UPDATES } from './lib/updates.mjs';

const hier = dirname(fileURLToPath(import.meta.url));
const API = 'https://discord.com/api';
const SITZUNG = '__Host-sitzung';
const STATE = '__Host-state';
const SITZUNG_MS = 7 * 24 * 3600 * 1000;
const PAKET_MAX_ALTER_MS = 48 * 3600 * 1000;
const PAKET_MAX_BYTES = 20 * 1024 * 1024;
const ANMELDUNGEN_JE_MINUTE = 30;

const KOPFZEILEN = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

// Die Kartenansicht (BlueMap) braucht Worker und Blob-Bilder; alles bleibt auf dieser Seite
const CSP_KARTE = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'";

const packe = promisify(gzip);

// Wie lange der Browser eine Kartendatei ohne Nachfragen behält. Immer „private“: alles liegt hinter der Anmeldung.
function kartenCache(rel) {
  if (/^\/assets\/.+-[\w-]{8}\.\w+$/.test(rel)) return 'private, max-age=31536000, immutable'; // Name ändert sich mit dem Inhalt
  if (rel.includes('/tiles/')) return 'private, max-age=86400'; // nach neuem Rendern höchstens einen Tag alt
  if (rel.endsWith('/live/players.json')) return 'private, max-age=60'; // die Karte fragt sonst jede Sekunde
  return 'private, no-cache';
}

const gleich = (a, b) => {
  const h = (x) => createHash('sha256').update(String(x)).digest();
  return timingSafeEqual(h(a), h(b));
};

const keksVon = (req, name) => {
  for (const teil of String(req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = teil.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
};
const keks = (name, wert, sekunden) => `${name}=${wert}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${sekunden}`;

function seite(titel, text, knopf) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="color-scheme" content="dark"><title>${titel} · C96 SMP</title>
<link rel="icon" href="/symbol.svg" type="image/svg+xml"><link rel="stylesheet" href="/stil.css"></head>
<body><main><section class="himmel"><div class="himmel-text"><h1 class="riese">Stats<span class="unter">C96 SMP · ${titel}</span></h1>
<p class="lead">${text}</p>${knopf ? '<p class="mehr"><a class="knopf hell" href="/anmelden">Mit Discord anmelden</a></p>' : ''}<p><a href="/datenschutz">Datenschutz</a></p></div></section></main></body></html>`;
}

function pruefePaket(p) {
  if (p?.version !== 1 || !Array.isArray(p.season?.spieler) || !p.season.server || !Array.isArray(p.zugang)
    || typeof p.koepfe !== 'object' || !Number.isFinite(Date.parse(p.erstellt))) throw new Error('Paket ungültig');
  return p;
}

export async function starteZugang(opt) {
  const jetzt = opt.jetzt ?? (() => Date.now());
  const discord = opt.discord ?? ((url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(10_000) }));
  const web = resolve(opt.web ?? join(hier, 'web'));
  const basis = new URL(opt.basisUrl).origin;
  const zurueckUrl = `${basis}/anmelden/zurueck`;
  for (const [name, wert, min] of [['clientId', opt.clientId, 1], ['clientSecret', opt.clientSecret, 1], ['sitzungsSchluessel', opt.sitzungsSchluessel, 32], ['uploadSchluessel', opt.uploadSchluessel, 16]]) {
    if (!wert || String(wert).length < min) throw new Error(`${name} fehlt oder ist zu kurz`);
  }

  // Farmen und Gebäude vom Bot; Karte = fertige BlueMap-Dateien in diesem Ordner (fehlt er, gibt es keine Karte)
  const bauwerke = opt.bauwerke ?? bauwerkeQuelle({ url: opt.bauwerkeUrl, schluessel: opt.bauwerkeSchluessel });
  const karte = opt.karte ? resolve(opt.karte) : null;
  const mitKarte = () => karte !== null && existsSync(join(karte, 'index.html'));

  let paket = null;
  if (existsSync(opt.paketDatei)) {
    try { paket = pruefePaket(JSON.parse(readFileSync(opt.paketDatei, 'utf8'))); } catch (e) { console.warn(`Gespeichertes Paket unbrauchbar: ${e.message}`); }
  }
  const frisch = () => paket !== null && jetzt() - Date.parse(paket.erstellt) < PAKET_MAX_ALTER_MS;

  // Besucherzählung (lib/besuche.mjs): Datei neben dem Paket; ein Fehler hier darf die Seite nie stören
  const besucheDatei = opt.besucheDatei ?? join(dirname(opt.paketDatei), 'besuche.json');
  const adminUuid = opt.adminUuid ? normUuid(opt.adminUuid) : null;
  let besuche = { tage: {} };
  try {
    if (existsSync(besucheDatei)) {
      const alt = JSON.parse(readFileSync(besucheDatei, 'utf8'));
      if (alt?.tage) besuche = alt;
    }
  } catch (e) { console.warn(`Besucherzählung neu begonnen: ${e.message}`); }
  // sichtbare Spieler (Ausgeblendete fehlen im Paket)
  const namen = () => new Map([...(paket.allzeit?.spieler ?? []), ...paket.season.spieler].map((s) => [normUuid(s.uuid), s.name]));
  const speichereBesuche = () => {
    writeFileSync(`${besucheDatei}.tmp`, JSON.stringify(besuche), { mode: 0o600 });
    renameSync(`${besucheDatei}.tmp`, besucheDatei);
  };
  function merke(wer, art) {
    try {
      const n = namen();
      zaehle(besuche, { uuid: wer.uuid ? normUuid(wer.uuid) : null, art, jetzt: jetzt(), namen: n });
      raeume(besuche, jetzt(), n);
      speichereBesuche();
    } catch (e) { console.warn(`Besucherzählung: ${e.message}`); }
  }
  const istAdmin = (wer) => adminUuid !== null && Boolean(wer.uuid) && normUuid(wer.uuid) === adminUuid;

  // Neue Bereiche bleiben eine Vorschau für die Verwaltung, bis ihr Schalter gesetzt ist (VERLAUF_OEFFENTLICH=1,
  // TEAMS_OEFFENTLICH=1). Hier gefiltert und nicht erst im Browser: Alle anderen bekommen die Daten gar nicht.
  const schalter = { verlauf: opt.verlaufOeffentlich, teams: opt.teamsOeffentlich };
  const fuer = (wer, stand) => {
    const aus = { ...stand };
    for (const [bereich, offen] of Object.entries(schalter)) {
      if (offen || !aus[bereich]) continue;
      if (istAdmin(wer)) aus[bereich] = { ...aus[bereich], vorschau: true };
      else delete aus[bereich];
    }
    return aus;
  };

  // Zusatzliste für von Hand gewhitelistete Spieler: { "discord": ["id", { "discord": "id", "uuid": "…" }] }
  function zusatz() {
    try {
      return JSON.parse(readFileSync(opt.zusatzDatei, 'utf8')).discord.map((e) => (typeof e === 'string' ? { discord: e, uuid: null } : e));
    } catch { return []; }
  }
  const mitglied = (id) => (frisch() ? [...paket.zugang, ...zusatz()].find((e) => e.discord === id) ?? null : null);

  const unterschrift = (last) => createHmac('sha256', opt.sitzungsSchluessel).update(last).digest('base64url');
  const neueSitzung = (id) => {
    const last = Buffer.from(JSON.stringify({ d: id, bis: jetzt() + SITZUNG_MS })).toString('base64url');
    return `${last}.${unterschrift(last)}`;
  };
  function angemeldet(req) {
    const [last, sig] = String(keksVon(req, SITZUNG) ?? '').split('.');
    if (!last || !sig || !gleich(sig, unterschrift(last))) return null;
    const { d, bis } = JSON.parse(Buffer.from(last, 'base64url').toString('utf8'));
    return bis > jetzt() ? mitglied(d) : null;
  }

  let fenster = 0;
  let zahl = 0;
  const gebremst = () => {
    const minute = Math.floor(jetzt() / 60_000);
    if (minute !== fenster) { fenster = minute; zahl = 0; }
    return ++zahl > ANMELDUNGEN_JE_MINUTE;
  };

  const antworte = (res, status, typ, inhalt, kopf = {}) => {
    res.writeHead(status, { ...KOPFZEILEN, 'Content-Type': typ, 'Cache-Control': 'no-store', ...kopf });
    res.end(inhalt);
  };
  const html = (res, status, titel, text, knopf = true, kopf) => antworte(res, status, 'text/html; charset=utf-8', seite(titel, text, knopf), kopf);
  const klartext = (res, status, text) => antworte(res, status, 'text/plain; charset=utf-8', text);
  const json = (res, wert) => antworte(res, 200, 'application/json; charset=utf-8', JSON.stringify(wert));

  async function datei(pfad, res) {
    let rel;
    try { rel = decodeURIComponent(pfad === '/' ? '/index.html' : pfad); } catch { return klartext(res, 404, 'Nicht gefunden'); }
    const ziel = resolve(web, `.${rel}`);
    if (rel.includes('\0') || !ziel.startsWith(web + sep)) return klartext(res, 404, 'Nicht gefunden');
    try {
      antworte(res, 200, TYPEN[extname(ziel).toLowerCase()] ?? 'application/octet-stream', await readFile(ziel), { 'Cache-Control': 'private, no-cache' });
    } catch { klartext(res, 404, 'Nicht gefunden'); }
  }

  // BlueMap: die Marker kommen frisch von uns, alles andere sind Dateien (Kacheln liegen oft nur gepackt vor)
  const gepackt = new Map(); // Skript und Stil der Karte, einmal gepackt
  async function karteAnfrage(req, pfad, res) {
    let rel;
    try { rel = decodeURIComponent(pfad.slice('/karte'.length)); } catch { return klartext(res, 404, 'Nicht gefunden'); }
    const kopf = { 'Cache-Control': 'private, no-cache', 'Content-Security-Policy': CSP_KARTE };
    const m = /^\/maps\/(\w+)\/live\/markers\.json$/.exec(rel);
    if (m && Object.hasOwn(KARTEN, m[1])) return antworte(res, 200, 'application/json; charset=utf-8', JSON.stringify(marker(await bauwerke.alle(), m[1])), kopf);
    if (rel === '/') rel = '/index.html';
    const ziel = resolve(karte, `.${rel}`);
    if (rel.includes('\0') || !ziel.startsWith(karte + sep)) return klartext(res, 404, 'Nicht gefunden');
    const typ = TYPEN[extname(ziel).toLowerCase()] ?? 'application/octet-stream';
    for (const [pfad2, liegtGepackt] of [[ziel, false], [`${ziel}.gz`, true]]) {
      try {
        const info = await stat(pfad2);
        if (!info.isFile()) continue;
        const packen = !liegtGepackt && /\.(js|css|svg)$/.test(rel) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
        const etag = `"${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}${liegtGepackt || packen ? '-gz' : ''}"`;
        const aus = { ...kopf, 'Cache-Control': kartenCache(rel), ETag: etag, Vary: 'Accept-Encoding' };
        if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ...KOPFZEILEN, ...aus }); return res.end(); }
        if (liegtGepackt || packen) aus['Content-Encoding'] = 'gzip';
        let inhalt = packen ? gepackt.get(etag) : null;
        if (!inhalt) {
          inhalt = await readFile(pfad2);
          if (packen) gepackt.set(etag, inhalt = await packe(inhalt));
        }
        return antworte(res, 200, typ, inhalt, aus);
      } catch { /* nächster Versuch */ }
    }
    // fehlende Kacheln sind normal (unerkundet)
    if (rel.includes('/tiles/')) { res.writeHead(204, { ...KOPFZEILEN, 'Cache-Control': 'private, max-age=3600' }); return res.end(); }
    return klartext(res, 404, 'Nicht gefunden');
  }

  async function zurueck(req, res, url) {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const gemerkt = keksVon(req, STATE);
    if (url.searchParams.get('error')) return html(res, 400, 'Abgebrochen', 'Die Anmeldung wurde abgebrochen.');
    if (!code || !state || !gemerkt || !gleich(state, gemerkt)) return html(res, 400, 'Nochmal', 'Die Anmeldung ist abgelaufen. Bitte neu starten.');
    if (gebremst()) return html(res, 429, 'Kurz warten', 'Gerade melden sich sehr viele an. Bitte in einer Minute noch einmal.');
    let id;
    try {
      const geheim = { client_id: opt.clientId, client_secret: opt.clientSecret };
      const t = await discord(`${API}/oauth2/token`, { method: 'POST', body: new URLSearchParams({ ...geheim, grant_type: 'authorization_code', code, redirect_uri: zurueckUrl }) });
      if (!t.ok) throw new Error(`Token: HTTP ${t.status}`);
      const { access_token: token } = await t.json();
      const ich = await discord(`${API}/users/@me`, { headers: { Authorization: `Bearer ${token}` } });
      if (!ich.ok) throw new Error(`Nutzer: HTTP ${ich.status}`);
      id = String((await ich.json()).id);
      // wir brauchen das Token nicht weiter
      await discord(`${API}/oauth2/token/revoke`, { method: 'POST', body: new URLSearchParams({ ...geheim, token }) }).catch(() => {});
    } catch (e) {
      console.error(`Anmeldung bei Discord fehlgeschlagen: ${e.message}`);
      return html(res, 502, 'Hakt gerade', 'Discord hat nicht geantwortet. Bitte gleich noch einmal.');
    }
    if (!frisch()) return html(res, 503, 'Pause', 'Die Statistik hat gerade keinen aktuellen Stand. Bitte später wiederkommen.', false);
    const wer = mitglied(id);
    if (!wer) return html(res, 403, 'Kein Zutritt', 'Du stehst nicht auf der Gästeliste. Rein kommt nur, wer auf der Whitelist des Servers steht.', false);
    merke(wer, 'anmeldung');
    res.writeHead(303, { ...KOPFZEILEN, Location: '/', 'Set-Cookie': [keks(SITZUNG, neueSitzung(id), SITZUNG_MS / 1000), keks(STATE, '', 0)] });
    res.end();
  }

  async function seitenAnfrage(req, res) {
    const url = new URL(req.url, basis);
    const pfad = url.pathname;
    if (req.method === 'POST' && pfad === '/abmelden') {
      res.writeHead(303, { ...KOPFZEILEN, Location: '/', 'Set-Cookie': keks(SITZUNG, '', 0) });
      return res.end();
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return klartext(res, 405, 'Nicht erlaubt');
    if (pfad === '/api/gesund') return klartext(res, 200, 'ok');
    if (pfad === '/robots.txt') return klartext(res, 200, 'User-agent: *\nDisallow: /\n');
    if (pfad === '/stil.css' || pfad === '/symbol.svg' || /^\/schrift\/[\w-]+\.ttf$/.test(pfad)) return datei(pfad, res);
    // Datenschutz darf jeder lesen, auch vor der Anmeldung (Link aus dem Discord)
    if (pfad === '/datenschutz' || pfad === '/datenschutz.html') return datei('/datenschutz.html', res);
    if (pfad === '/anmelden') {
      const state = randomBytes(18).toString('base64url');
      const q = new URLSearchParams({ response_type: 'code', client_id: opt.clientId, scope: 'identify', redirect_uri: zurueckUrl, state });
      res.writeHead(303, { ...KOPFZEILEN, Location: `https://discord.com/oauth2/authorize?${q}`, 'Set-Cookie': keks(STATE, state, 600) });
      return res.end();
    }
    if (pfad === '/anmelden/zurueck') return zurueck(req, res, url);

    const wer = angemeldet(req);
    if (!wer) {
      if (pfad === '/') return html(res, 200, 'Nur für Mitspieler', 'Hier stehen die Statistiken unseres Servers. Rein kommt, wer auf der Whitelist steht.');
      return klartext(res, 401, 'Nicht angemeldet');
    }
    if (pfad === '/api/daten') return json(res, fuer(wer, (url.searchParams.get('ansicht') === 'allzeit' && paket.allzeit) || paket.season));
    // Admin-Bereich: eigener Teil des Pakets, hier geprüft; alle anderen erfahren nicht einmal, dass es ihn gibt
    if (pfad === '/api/admin' && istAdmin(wer) && paket.admin) return json(res, paket.admin);
    // Achievements: eigene Daten immer, die der anderen nur mit ACHIEVEMENTS_ALLE=1 (oder als Verwaltung). Gefiltert hier, nicht im Browser.
    if (pfad === '/api/achievements') {
      const a = paket.achievements;
      if (!a) return klartext(res, 404, 'Nicht gefunden');
      const eigene = wer.uuid ? normUuid(wer.uuid) : null;
      const alle = opt.achievementsAlle || istAdmin(wer);
      const spieler = Object.fromEntries(Object.entries(a.spieler).filter(([u]) => alle || u === eigene));
      return json(res, { aufgaben: a.aufgaben, spieler, ich: eigene, alle: Boolean(alle), stand: paket.erstellt });
    }
    if (pfad === '/api/ich') return json(res, { uuid: wer.uuid ?? null, ...(istAdmin(wer) ? { admin: true } : {}) });
    if (pfad === '/api/besuche' && istAdmin(wer)) {
      const n = namen();
      raeume(besuche, jetzt(), n);
      return json(res, bericht(besuche, jetzt(), n));
    }
    if (pfad === '/api/updates') return json(res, { updates: UPDATES });
    if (pfad === '/api/bauwerke') return json(res, { bauwerke: await bauwerke.alle(), karte: mitKarte() });
    const b = /^\/api\/bauwerke\/bild\/(\d{1,18})$/.exec(pfad);
    if (b) {
      const bild = await bauwerke.bild(Number(b[1]));
      return bild ? antworte(res, 200, bild.typ, bild.inhalt, { 'Cache-Control': 'private, max-age=86400' }) : klartext(res, 404, 'Nicht gefunden');
    }
    if (mitKarte() && pfad === '/karte') { res.writeHead(303, { ...KOPFZEILEN, Location: '/karte/' }); return res.end(); }
    if (mitKarte() && pfad.startsWith('/karte/')) return karteAnfrage(req, pfad, res);
    const k = /^\/api\/kopf\/([0-9a-fA-F-]{32,36})\.png$/.exec(pfad);
    if (k) {
      const b64 = paket.koepfe[normUuid(k[1])];
      if (!b64) return klartext(res, 404, 'Nicht gefunden');
      return antworte(res, 200, 'image/png', Buffer.from(b64, 'base64'), { 'Cache-Control': 'private, max-age=3600' });
    }
    if (pfad.startsWith('/api/')) return klartext(res, 404, 'Nicht gefunden');
    // Seitenaufruf = die Seite wurde geladen (nicht das minütliche Nachladen der Daten)
    if (req.method === 'GET' && (pfad === '/' || pfad === '/index.html')) merke(wer, 'aufruf');
    return datei(pfad, res);
  }

  function empfang(req, res) {
    const fertig = (status, text = '') => klartext(res, status, text);
    if (req.method !== 'PUT' || req.url !== '/paket') return fertig(404, 'Nicht gefunden');
    const von = String(req.socket.remoteAddress).replace(/^::ffff:/, '');
    if (opt.erlaubteIp && von !== opt.erlaubteIp) return fertig(403, 'Adresse nicht erlaubt');
    if (!gleich(req.headers.authorization ?? '', `Bearer ${opt.uploadSchluessel}`)) return fertig(401, 'Schlüssel fehlt oder falsch');
    const teile = [];
    let laenge = 0;
    req.on('data', (t) => {
      laenge += t.length;
      if (laenge > PAKET_MAX_BYTES) req.destroy();
      else teile.push(t);
    });
    req.on('end', () => {
      try {
        const roh = Buffer.concat(teile);
        const neu = pruefePaket(JSON.parse(roh.toString('utf8')));
        writeFileSync(`${opt.paketDatei}.tmp`, roh, { mode: 0o600 });
        renameSync(`${opt.paketDatei}.tmp`, opt.paketDatei);
        paket = neu;
        res.writeHead(204);
        res.end();
      } catch (e) {
        fertig(400, e.message);
      }
    });
  }

  const sicher = (behandle) => async (req, res) => {
    try { await behandle(req, res); } catch (e) {
      console.error(e);
      if (!res.headersSent) res.writeHead(500);
      res.end('Interner Fehler');
    }
  };
  const lausche = (server, port, host) => new Promise((ok, fehl) => { server.once('error', fehl); server.listen(port, host, ok); });
  const oeffentlich = http.createServer(sicher(seitenAnfrage));
  const intern = http.createServer(sicher(empfang));
  await lausche(oeffentlich, opt.port ?? 8080, opt.host ?? '127.0.0.1');
  await lausche(intern, opt.uploadPort ?? 8081, opt.uploadHost ?? '127.0.0.1');

  return {
    port: oeffentlich.address().port,
    uploadPort: intern.address().port,
    async schliesse() {
      for (const s of [oeffentlich, intern]) {
        s.closeAllConnections?.();
        await new Promise((ok) => s.close(ok));
      }
    },
  };
}

// --- CLI: Einstellungen aus der Umgebung, Geheimnisse aus Dateien ---
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const daten = env.DATEN ?? '/daten';
  const geheim = (name) => readFileSync(join(env.GEHEIM ?? '/geheim', name), 'utf8').trim();
  const sitzungsDatei = join(daten, 'sitzungs-schluessel');
  if (!existsSync(sitzungsDatei)) writeFileSync(sitzungsDatei, randomBytes(32).toString('hex'), { mode: 0o600 });
  const z = await starteZugang({
    basisUrl: env.BASIS_URL, clientId: env.DISCORD_CLIENT_ID, clientSecret: geheim('discord-client-secret'),
    sitzungsSchluessel: readFileSync(sitzungsDatei, 'utf8').trim(), uploadSchluessel: geheim('upload-schluessel'),
    paketDatei: join(daten, 'paket.json'), zusatzDatei: join(daten, 'zusatz-zugang.json'),
    host: env.HOST ?? '127.0.0.1', port: Number(env.PORT ?? 8080),
    uploadHost: env.UPLOAD_HOST ?? '127.0.0.1', uploadPort: Number(env.UPLOAD_PORT ?? 8081), erlaubteIp: env.ERLAUBTE_IP || undefined,
    adminUuid: env.ADMIN_UUID || undefined,
    verlaufOeffentlich: env.VERLAUF_OEFFENTLICH === '1',
    teamsOeffentlich: env.TEAMS_OEFFENTLICH === '1',
    bauwerkeUrl: env.BAUWERKE_URL || undefined,
    bauwerkeSchluessel: env.BAUWERKE_URL ? geheim('bauwerke-schluessel') : undefined,
    karte: env.KARTE ?? join(daten, 'karte'),
    achievementsAlle: env.ACHIEVEMENTS_ALLE === '1',
  });
  console.log(`Statistik-Website auf Port ${z.port}, Empfang auf Port ${z.uploadPort}`);
}
