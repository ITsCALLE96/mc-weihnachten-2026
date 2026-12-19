// Statistikseite – eine Seite, Ansichten per Hash (dahinter ?sort=…&r=auf|ab&q=…&kat=…&sp=… für Sortierung und Filter):
// #/, #/momente, #/ehrungen, #/listen[/<titel-id>], #/listen/wert/<schluessel>, #/spieler, #/spieler/<name>[/vs/<name>], #/tagebuch[/<datum>]
// Daten: GET /api/daten (Vertrag: ../DATENFORMAT.md), jede Minute neu geladen. GET /api/ich gibt es nur hinter der Anmeldung.

import { liesHash, baueHash, sortiere, naechste, passtName, vergleichswert } from './sortieren.js';
import { ERHALTEN, erhalteneDiamanten, ergaenze } from './abgeleitet.js';
import { wannText, satzHtml } from './zuerst.js';
import { zeigeVerlauf } from './verlauf-ansicht.js';
import { seiteHtml as bauwerkeHtml } from './bauwerke.js';
import { trefferHtml } from './wo.js';
import { seiteHtml as updatesHtml } from './updates.js';
import { teamFarbe, mitgliedText } from './teams.js';
import { zeigeAchievements } from './achievements.js';

const FARBEN = ['diamant', 'gold', 'redstone', 'smaragd', 'amethyst', 'kupfer', 'lapis', 'schnee'];
const ZEILEN_ANFANG = 60;

let daten = null;
// 'season' = laufende Season, 'allzeit' = alle Seasons zusammen (Wahl bleibt im Browser gemerkt)
let ansicht = 'season';
try { if (localStorage.getItem('mc-statistik-ansicht') === 'allzeit') ansicht = 'allzeit'; } catch { /* ohne Speicher */ }
let online = new Set();
let ereignisse = [];
const profilZustand = { kategorie: 'alle', suche: '', alle: false, offen: null, wer: 'alle', sort: 'kategorie', r: 'auf' };
const listenZustand = { kategorie: 'alle', suche: '', alle: false, sort: 'beteiligung', r: 'ab', sp: '' };
const rangZustand = { r: 'ab', sp: '' };
const spielerZustand = { sort: 'custom:play_time', r: 'ab', sp: '' };

// Auswahl ⇄ Adresse: Name in der Adresse, Feld im Zustand, Vorgabe
const FELDER = {
  listen: [['sort', 'sort', 'beteiligung'], ['r', 'r', 'ab'], ['q', 'suche', ''], ['kat', 'kategorie', 'alle'], ['sp', 'sp', '']],
  rang: [['r', 'r', 'ab'], ['sp', 'sp', '']],
  spieler: [['sort', 'sort', 'custom:play_time'], ['r', 'r', 'ab'], ['sp', 'sp', '']],
  profil: [['sort', 'sort', 'kategorie'], ['r', 'r', 'auf'], ['q', 'suche', ''], ['kat', 'kategorie', 'alle']],
};
function ausAdresse(zustand, felder, p) {
  for (const [name, feld, vorgabe] of felder) zustand[feld] = p.get(name) ?? vorgabe;
  if (zustand.r !== 'auf') zustand.r = 'ab';
}
// ohne neuen Verlaufseintrag und ohne hashchange: nur die Adresse passt sich an
function inAdresse(zustand, felder) {
  const pfad = (location.hash || '#/').split('?')[0];
  const werte = Object.fromEntries(felder.map(([name, feld]) => [name, zustand[feld]]));
  const neu = baueHash(pfad, werte, Object.fromEntries(felder.map(([name, , v]) => [name, v])));
  history.replaceState(null, '', neu);
}
let listenAdresse = '#/listen'; // „← Alle Listen“ führt zur zuletzt gewählten Auswahl zurück

const kopfzelle = (zustand, spalte, text, vorgabe, klasse = '') => {
  const an = zustand.sort === spalte;
  return `<th scope="col"${klasse ? ` class="${klasse}"` : ''} aria-sort="${an ? (zustand.r === 'ab' ? 'descending' : 'ascending') : 'none'}">
    <button type="button" class="sortknopf" data-sort="${spalte}" data-vorgabe="${vorgabe}">${esc(text)}<span aria-hidden="true">${an ? (zustand.r === 'ab' ? '▼' : '▲') : '↕'}</span></button></th>`;
};
function verdrahteKoepfe(el, zustand, neu) {
  for (const b of el.querySelectorAll('[data-sort]')) {
    b.addEventListener('click', () => {
      Object.assign(zustand, naechste(zustand, b.dataset.sort, b.dataset.vorgabe));
      neu();
      document.querySelector(`[data-sort="${CSS.escape(b.dataset.sort)}"]`)?.focus({ preventScroll: true });
    });
  }
}
const richtungText = (zustand, alsText) => (alsText ? (zustand.r === 'auf' ? 'A bis Z ↑' : 'Z bis A ↓') : (zustand.r === 'ab' ? 'Höchste zuerst ↓' : 'Niedrigste zuerst ↑'));

// Leiste über einer Liste: Sortierung (optional), Richtung, Spielersuche
function sortleiste(zustand, auswahl, platzhalter = 'Spieler suchen') {
  const wahl = auswahl ? `<label>Sortieren nach <select data-sortwahl>${auswahl}</select></label>` : '';
  return `<div class="sortleiste">${wahl}<button type="button" class="chip" data-richtung></button>
    <input class="suche" type="search" placeholder="${platzhalter}" aria-label="${platzhalter}" value="${esc(zustand.sp)}" data-spielersuche></div>`;
}
function verdrahteLeiste(el, zustand, neu, alsText = () => false) {
  const knopf = el.querySelector('[data-richtung]');
  const wahl = el.querySelector('[data-sortwahl]');
  const beschrifte = () => { knopf.textContent = richtungText(zustand, alsText()); if (wahl) wahl.value = zustand.sort; };
  knopf.addEventListener('click', () => { zustand.r = zustand.r === 'ab' ? 'auf' : 'ab'; neu(); });
  wahl?.addEventListener('change', () => { zustand.sort = wahl.value; zustand.r = wahl.selectedOptions[0].dataset.vorgabe; neu(); });
  el.querySelector('[data-spielersuche]').addEventListener('input', (ev) => { zustand.sp = ev.target.value; zustand.alle = false; neu(); });
  return beschrifte;
}
let ich = null; // { uuid } der angemeldeten Person
const main = document.getElementById('inhalt');

// ---------- Formatierung ----------

const zahl = new Intl.NumberFormat('de-DE');
const zahl1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const relativ = new Intl.RelativeTimeFormat('de', { numeric: 'auto' });
const datumKurz = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
const datumLang = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const uhrzeit = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

const fmt = {
  anzahl: (n) => zahl.format(n),
  zeit(ticks) {
    const min = Math.round(ticks / 1200);
    if (min < 60) return `${min} Min.`;
    const std = Math.floor(min / 60);
    if (std < 48) return `${std} Std.${min % 60 ? ` ${min % 60} Min.` : ''}`;
    const tage = Math.floor(std / 24);
    return `${tage} ${tage === 1 ? 'Tag' : 'Tage'} ${std % 24} Std.`;
  },
  minuten(min) { return fmt.zeit(min * 1200); },
  stunden: (ticks) => zahl.format(Math.round(ticks / 72000)),
  km: (cm) => (cm >= 10000000 ? zahl.format(Math.round(cm / 100000)) : zahl1.format(cm / 100000)),
  strecke(cm) {
    const m = cm / 100;
    return m < 1000 ? `${zahl.format(Math.round(m))} m` : `${zahl1.format(m / 1000)} km`;
  },
  schaden: (z) => `${zahl.format(Math.round(z / 20))} Herzen`,
  wert(einheit, roh) {
    if (einheit === 'zeit') return fmt.zeit(roh);
    if (einheit === 'strecke') return fmt.strecke(roh);
    if (einheit === 'schaden') return fmt.schaden(roh);
    return fmt.anzahl(roh);
  },
  vor(iso) {
    if (!iso) return 'nie';
    const s = Math.min(0, (new Date(iso) - Date.now()) / 1000);
    const stufen = [[60, 'second'], [3600, 'minute'], [86400, 'hour'], [604800, 'day'], [Infinity, 'week']];
    const teiler = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800 };
    for (const [grenze, einheit] of stufen) {
      if (Math.abs(s) < grenze) return relativ.format(Math.round(s / teiler[einheit]), einheit);
    }
    return '';
  },
};

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]);

function hash(text) {
  let h = 2166136261;
  for (const z of text) h = Math.imul(h ^ z.codePointAt(0), 16777619);
  return h >>> 0;
}
const farbeVon = (uuid) => FARBEN[hash(uuid) % (FARBEN.length - 1)];
const kopf = (uuid, groesse, alt = '') =>
  `<img src="/api/kopf/${encodeURIComponent(uuid)}.png" alt="${esc(alt)}" width="${groesse}" height="${groesse}" loading="lazy" decoding="async">`;
const profilLink = (name) => `#/spieler/${encodeURIComponent(name)}`;

// Pixel-Symbole (8×8), X = gefüllt
const SYMBOLE = {
  tod: ['.XXXXXX.', 'XXXXXXXX', 'X..XX..X', 'X..XX..X', 'XXXXXXXX', '.XX..XX.', '.X.XX.X.', '........'],
  join: ['...XX...', '..XXXX..', '.XXXXXX.', 'XXXXXXXX', '...XX...', '...XX...', '...XX...', '...XX...'],
  quit: ['...XX...', '...XX...', '...XX...', '...XX...', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...'],
  fortschritt: ['...XX...', '...XX...', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '.XXXXXX.', '.XX..XX.', 'X......X'],
  start: ['........', '.XXXXXX.', '.X....X.', '.X.XX.X.', '.X.XX.X.', '.X....X.', '.XXXXXX.', '........'],
};
const SYMBOLFARBE = { tod: '#eef2ff', join: '#3ccf6e', quit: '#8c94c0', fortschritt: '#f6c744', start: '#4fd6dc', stopp: '#ef5a50' };
function symbol(typ) {
  const raster = SYMBOLE[typ] ?? SYMBOLE.start;
  let rects = '';
  raster.forEach((zeile, y) => [...zeile].forEach((z, x) => { if (z === 'X') rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`; }));
  return `<svg viewBox="0 0 8 8" shape-rendering="crispEdges" fill="${SYMBOLFARBE[typ] ?? '#eef2ff'}" aria-hidden="true">${rects}</svg>`;
}

// ---------- Kennzahlen pro Spieler (für Profil und Ränge) ----------

const summe = (w, praefix) => Object.entries(w).reduce((s, [k, v]) => (k.startsWith(praefix) ? s + v : s), 0);
const PROFILZAHLEN = [
  { id: 'spielzeit', name: 'Spielzeit', farbe: 'gold', wert: (w) => w['custom:play_time'] ?? 0,
    zeige: (t) => (t >= 72000 ? `${fmt.stunden(t)} Std.` : fmt.zeit(t)) },
  { id: 'tode', name: 'Tode', farbe: 'redstone', wert: (w) => w['custom:deaths'] ?? 0, zeige: fmt.anzahl },
  { id: 'strecke', name: 'Unterwegs', farbe: 'diamant', zeige: fmt.strecke,
    wert: (w) => Object.entries(w).reduce((s, [k, v]) => (k.startsWith('custom:') && k.endsWith('_one_cm') && k !== 'custom:fall_one_cm' ? s + v : s), 0) },
  { id: 'abgebaut', name: 'Blöcke abgebaut', farbe: 'kupfer', wert: (w) => summe(w, 'mined:'), zeige: fmt.anzahl },
  { id: 'mobs', name: 'Mobs erledigt', farbe: 'smaragd', wert: (w) => w['custom:mob_kills'] ?? 0, zeige: fmt.anzahl },
  { id: 'diamanten', name: 'Diamanterze', farbe: 'amethyst', wert: (w) => (w['mined:diamond_ore'] ?? 0) + (w['mined:deepslate_diamond_ore'] ?? 0), zeige: fmt.anzahl },
  { id: 'erhalten', name: 'Diamanten erhalten', farbe: 'diamant', wert: erhalteneDiamanten, zeige: fmt.anzahl },
];

function rang(spieler, wertVon, uuid) {
  const eigen = wertVon(spieler.find((s) => s.uuid === uuid)?.werte ?? {});
  if (!eigen) return null;
  return 1 + spieler.filter((s) => wertVon(s.werte) > eigen).length;
}

// ---------- Rahmen ----------

function setzeTitel(teil) {
  const name = daten?.server?.name ?? 'Server';
  document.title = teil ? `${teil} · ${name}` : `Stats · ${name}`;
  for (const el of document.querySelectorAll('[data-servername]')) el.textContent = name;
}

function markiereNavi(bereich) {
  for (const a of document.querySelectorAll('[data-navi]')) {
    if (a.dataset.navi === bereich) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  for (const g of document.querySelectorAll('.navi .gruppe')) g.classList.toggle('aktiv', Boolean(g.querySelector('[aria-current]')));
}

// ---------- Menü: Gruppen zum Aufklappen, auf dem Handy hinter einem Knopf ----------

const menueKnopf = document.querySelector('.menue-knopf');
const navi = document.querySelector('.navi');
function schliesseMenue() {
  for (const g of navi.querySelectorAll('details[open]')) g.open = false;
  navi.classList.remove('offen');
  menueKnopf.setAttribute('aria-expanded', 'false');
}
menueKnopf.addEventListener('click', () => {
  const offen = navi.classList.toggle('offen');
  menueKnopf.setAttribute('aria-expanded', String(offen));
});
document.addEventListener('click', (e) => {
  if (e.target.closest('.navi a') || !e.target.closest('.leiste')) schliesseMenue();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') schliesseMenue(); });

const spielerVon = (uuid) => daten.spieler.find((s) => s.uuid === uuid);

// ---------- Season / Allzeit ----------

function zeitraumText() {
  const s = daten.server;
  if (s.ansicht === 'allzeit') return `Allzeit · ${s.seasons.length} Seasons`;
  return `Season ${s.seasonName}`;
}

function umschalter(stil = '') {
  if ((daten.server.seasons ?? []).length < 2) return '';
  const knopf = (wert, text) => `<button type="button" data-ansicht="${wert}" aria-pressed="${ansicht === wert}">${text}</button>`;
  return `<div class="umschalter${stil ? ` ${stil}` : ''}" role="group" aria-label="Zeitraum">${knopf('season', 'Diese Season')}${knopf('allzeit', 'Allzeit')}</div>`;
}

async function wechsleAnsicht(neu) {
  if (neu === ansicht) return;
  ansicht = neu;
  try { localStorage.setItem('mc-statistik-ansicht', neu); } catch { /* ohne Speicher */ }
  const y = window.scrollY;
  try { await laden(); } catch { return; }
  zeichne();
  window.scrollTo(0, y);
}

// ---------- Übersicht ----------

function ansichtUebersicht() {
  const g = daten.gesamt;
  const s = daten.server;
  const zusammen = daten.zusammen ?? [];
  main.innerHTML = `
    ${daten.verlauf ? '<section class="band band-dunkel verlauf" aria-label="Verlauf" data-verlauf></section>' : ''}
    <section class="himmel">
      <canvas class="schnee" aria-hidden="true"></canvas>
      <div class="himmel-text">
        <h1 class="riese">Stats<span class="unter">${esc(s.name)} · ${esc(zeitraumText())}</span></h1>
        <p class="lead">Wer ist drauf, wer führt – und wer liegt schon wieder auf dem Friedhof.</p>
        <p class="status" data-status></p>
        ${umschalter()}
        ${s.testmodus ? '<br><span class="testhinweis">Testdaten – Spieler und Werte sind erfunden</span>' : ''}
      </div>
    </section>

    <section class="band band-tiefer" aria-label="Auf einen Blick">
      <div class="band-innen kennzahlen">
        <div class="zahlblock f-smaragd"><b data-online-zahl>${online.size}</b><span>Gerade online</span></div>
        <div class="zahlblock f-gold"><b>${fmt.stunden(g.spielzeit)}</b><span>Stunden gespielt</span></div>
        <div class="zahlblock f-redstone"><b>${fmt.anzahl(g.tode)}</b><span>Tode</span></div>
        <div class="zahlblock f-diamant"><b>${fmt.km(g.strecke)}</b><span>Kilometer unterwegs</span></div>
      </div>
    </section>

    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Die großen Acht</h2><p>Dieselben wie an den Figuren im Hub. Titel anklicken für die ganze Liste.</p></div>
        <div class="listen">${gruppe('haupt').map((l) => bestenliste(l, 5)).join('')}</div>
      </div>
    </section>
    ${momenteAnriss()}

    ${zusammen.length ? `
    <section class="band band-tiefer">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Was wir alle zusammen geschafft haben</h2><p>Alle Spieler in einen Topf.</p></div>
        <ul class="zusammen">${zusammen.map((z, i) => `<li class="f-${farbeNr(i)}"><b>${esc(z.zahl)}</b><span>${esc(z.titel)}</span><p>${esc(z.text)}</p></li>`).join('')}</ul>
      </div>
    </section>` : ''}

    ${daten.ehrungen.length ? `
    <section class="band band-tiefer">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Ehrungen</h2><p><a href="#/ehrungen">Alle ${daten.ehrungen.length} ansehen</a></p></div>
        ${urkunden(auswahlEhrungen())}
      </div>
    </section>` : ''}

    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Live</h2><p>Was gerade auf dem Server passiert.</p></div>
        <div class="live">
          <div class="kasten"><h3><span class="punkt" data-online-punkt></span>Gerade online</h3><div data-online></div></div>
          <div class="kasten"><h3>Letzte Ereignisse</h3><ol class="ereignisse" data-ereignisse></ol></div>
        </div>
      </div>
    </section>

    ${daten.fakten.length ? `
    <section class="band band-gold">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Wusstest du?</h2></div>
        <div class="fakt">
          <p class="fakt-text" data-fakt aria-live="polite"></p>
          <button class="knopf" type="button" data-naechster-fakt ${daten.fakten.length < 2 ? 'disabled' : ''}>Noch einer</button>
        </div>
      </div>
    </section>` : ''}

    ${gruppe('mehr').length ? `
    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Außerdem</h2><p><a href="#/listen">Alle Listen ansehen</a></p></div>
        <div class="listen">${gruppe('mehr').slice(0, 3).map((l) => bestenliste(l, 3)).join('')}</div>
      </div>
    </section>` : ''}

    ${gruppe('spass').length ? `
    <section class="band band-tiefer">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Kurioses</h2><p>Titel, um die niemand gebeten hat.</p></div>
        <div class="listen">${gruppe('spass').slice(-6).map((l) => bestenliste(l, 3)).join('')}</div>
      </div>
    </section>` : ''}

    ${daten.tage.length ? `
    <section class="band band-tiefer">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Spielzeit pro Tag</h2><p>Alle zusammen. Tag anklicken für das Tagebuch: wer war wann online.</p></div>
        ${tagesSaeulen(daten.tage)}
      </div>
    </section>` : ''}
  `;
  zeigeStatus();
  zeigeOnline();
  zeigeEreignisse();
  zeigeFakt();
  zeigeVerlaufJetzt();
  startSchnee(main.querySelector('.schnee'));
}

// nur da, wenn der Server den Verlauf mitschickt (bis zur Freigabe nur an die Verwaltung)
function zeigeVerlaufJetzt() {
  const wurzel = main.querySelector('[data-verlauf]');
  if (!wurzel || !daten.verlauf) return;
  zeigeVerlauf(wurzel, { verlauf: daten.verlauf, teams: daten.teams, name: (u) => spielerVon(u)?.name ?? 'Unbekannt', fmtWert: fmt.wert, ich: ich?.uuid });
}

const gruppe = (name) => daten.bestenlisten.filter((l) => l.gruppe === name);
const farbeNr = (i) => FARBEN[i % FARBEN.length];

function bestenliste(liste, anzahl) {
  const farbe = farbeNr(daten.bestenlisten.indexOf(liste));
  const zeilen = liste.eintraege.slice(0, anzahl).map((e, platz) => {
    const sp = spielerVon(e.uuid);
    if (!sp) return '';
    return `<li><a href="${profilLink(sp.name)}">
      <span class="platz">${platz + 1}</span>${kopf(sp.uuid, platz ? 24 : 40)}
      <span class="name">${esc(sp.name)}</span><span class="wert">${esc(fmt.wert(liste.einheit, e.wert))}</span></a></li>`;
  }).join('');
  const marke = abzeichenZeile(liste);
  return `<article class="liste f-${farbe}"><h3><a href="#/listen/${liste.id}">${esc(liste.titel)}</a></h3><p class="unter">${esc(liste.unter)}</p><ol>${zeilen}</ol>${marke}${liste.spruch ? `<p class="spruch">${esc(liste.spruch)}</p>` : ''}</article>`;
}

// ---------- Große Momente ----------

function momentZeile(e) {
  const wer = e.uuids.map(spielerVon).filter(Boolean);
  if (!wer.length) return '';
  const namen = wer.map((sp) => `<a href="${profilLink(sp.name)}">${esc(sp.name)}</a>`);
  return `<li><time>${esc(wannText(e))}</time><span class="koepfe">${wer.map((sp) => kopf(sp.uuid, 40)).join('')}</span><p>${satzHtml(e.satz, namen)}</p></li>`;
}

const momenteListe = (liste) => `<ol class="momente">${liste.map(momentZeile).join('')}</ol>`;

// Startseite: die vier letzten, in der Reihenfolge, in der sie passiert sind
function momenteAnriss() {
  const liste = daten.zuerst?.eintraege ?? [];
  if (!liste.length) return '';
  return `<section class="band band-tiefer"><div class="band-innen">
    <div class="titel-zeile"><h2 class="titel">Große Momente</h2><p><a href="#/momente">Die ganze Chronik lesen</a></p></div>
    ${momenteListe(liste.slice(-4))}</div></section>`;
}

function ansichtMomente() {
  const liste = daten.zuerst?.eintraege ?? [];
  const seit = liste.length ? new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' }).format(new Date(daten.zuerst.seit)) : '';
  main.innerHTML = `<section class="band band-dunkel"><div class="band-innen">
    <h1 class="titel">Große Momente auf dem Server</h1>
    <p class="lead">${liste.length ? `Was hier seit der Eröffnung am ${esc(seit)} zum ersten Mal passiert ist. Zum Nachlesen und Schwelgen.` : 'Noch ist nichts passiert, das man seinen Enkeln erzählen müsste.'}</p>
    ${liste.length ? momenteListe(liste) : ''}</div></section>
    ${nochOffen()}`;
}

// klein am Ende, ohne Namen und ohne Druck
function nochOffen() {
  const offen = daten.zuerst?.offen ?? [];
  if (!offen.length) return '';
  return `<section class="band band-tiefer"><div class="band-innen noch-offen">
    <h2>Was noch keiner geschafft hat</h2>
    <p>Läuft ja nicht weg.</p>
    <ul>${offen.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div></section>`;
}

// ---------- Teams ----------

// Name als Link, wenn es zu der Person eine Profilseite gibt (neue Mitglieder ohne Spielwerte haben noch keine)
function teamKopf(m, rolle = '') {
  const sp = spielerVon(m.uuid);
  const name = sp?.name ?? m.name ?? 'Neuzugang';
  const innen = `${kopf(m.uuid, 40)}<span>${esc(name)}${rolle ? `<small>${rolle}</small>` : ''}</span>`;
  return `<li>${sp ? `<a href="${profilLink(sp.name)}">${innen}</a>` : `<div>${innen}</div>`}</li>`;
}

function teamMoment(e) {
  const namen = e.uuids.map(spielerVon).filter(Boolean).map((sp) => `<a href="${profilLink(sp.name)}">${esc(sp.name)}</a>`);
  return namen.length ? `<li><time>${esc(wannText(e))}</time><p>${satzHtml(e.satz, namen)}</p></li>` : '';
}

const TEAM_ZAHLEN = [
  ['spielzeit', 'Stunden gespielt', (v) => fmt.stunden(v)], ['mobs', 'Mobs erledigt', fmt.anzahl], ['abgebaut', 'Blöcke abgebaut', fmt.anzahl],
  ['spenden', 'Items gespendet', fmt.anzahl], ['fortschritte', 'Erfolge', fmt.anzahl],
];

function teamKarte(t) {
  const f = teamFarbe(t.farbe);
  const rolle = (m) => (m.uuid === t.leiter ? 'Leitung' : t.mods.includes(m.uuid) ? 'Mod' : '');
  const rang = { Leitung: 0, Mod: 1, '': 2 };
  const mitglieder = [...t.mitglieder].sort((a, b) => rang[rolle(a)] - rang[rolle(b)]);
  return `<article class="team" style="--team:${f.grund}">
    <header><span class="team-kuerzel" style="background:${f.grund};color:${f.schrift}">[${esc(t.kuerzel)}]</span><h2>${esc(t.name)}</h2><p>${mitgliedText(t)}</p></header>
    <ul class="team-leute">${mitglieder.map((m) => teamKopf(m, rolle(m))).join('')}${t.verborgen ? `<li class="team-still">+${t.verborgen} ${t.verborgen === 1 ? 'Mitglied' : 'Mitglieder'}</li>` : ''}</ul>
    ${t.summen ? `<h3>Zusammen geschafft</h3><dl class="team-zahlen">${TEAM_ZAHLEN.map(([id, text, zeige]) => `<div><dd>${zeige(t.summen[id])}</dd><dt>${text}</dt></div>`).join('')}</dl>` : ''}
    ${t.momente.length ? `<h3>Aus der Chronik</h3><ol class="team-momente">${t.momente.map(teamMoment).join('')}</ol>` : ''}
  </article>`;
}

// nach Gründung sortiert, nie nach Zahlen
function ansichtTeams() {
  const liste = daten.teams.liste;
  main.innerHTML = `<section class="band band-dunkel"><div class="band-innen">
    ${daten.teams.vorschau ? '<p class="v-vorschau">Vorschau: Diesen Reiter siehst bisher nur du.</p>' : ''}
    <h1 class="titel">Teams</h1>
    <p class="lead">${liste.length ? 'Wer mit wem unter einer Flagge rumläuft. Keine Tabelle, kein Pokal, nur Leute, die sich freiwillig denselben Namen ans Schild hängen.' : 'Noch hat sich keiner zusammengerottet. Allein bauen geht auch, ist nur leiser.'}</p>
    <div class="teams">${liste.map(teamKarte).join('')}</div></div></section>`;
}

// ---------- Ehrungen ----------

function abzeichenZeile(liste) {
  const a = liste.ausreisser;
  const sp = a && spielerVon(a.uuid);
  return sp ? `<p class="liste-abzeichen"><b>★ ${esc(a.titel)}: ${esc(sp.name)}</b>${esc(a.text)}</p>` : '';
}

// Abzeichen (Ausreißer, Schnapszahl) sind immer gold mit Stern
const ABZEICHEN = new Set(['ausreisser', 'schnaps']);

// Für die Startseite: von jeder Art eine, höchstens vier
function auswahlEhrungen() {
  const arten = new Map();
  for (const e of daten.ehrungen) if (!arten.has(e.id)) arten.set(e.id, e);
  return [...arten.values()].slice(0, 4);
}

function urkunden(liste) {
  return `<ul class="urkunden">${liste.map((e, i) => {
    const sp = spielerVon(e.uuid);
    if (!sp) return '';
    return `<li class="${ABZEICHEN.has(e.id) ? 'abzeichen f-gold' : `f-${farbeNr(i + 1)}`}"><a href="${profilLink(sp.name)}">${kopf(sp.uuid, 56)}
      <span><small>${esc(e.titel)}</small><b>${esc(sp.name)}</b></span></a><p>${esc(e.text)}</p></li>`;
  }).join('')}</ul>`;
}

const EHRUNG_ARTEN = [
  ['ausreisser', 'Ausreißer', 'Weit weg von allen anderen: mindestens doppelt so viel wie Platz 2.'],
  ['held', 'Held der Woche', 'Größter Zuwachs in den letzten sieben Tagen.'],
  ['fotofinish', 'Fotofinish', 'Der knappste Abstand zwischen Platz 1 und 2.'],
  ['allrounder', 'Allrounder', 'Am häufigsten unter den ersten drei.'],
  ['silber', 'Dauer-Silber', 'Am häufigsten Zweiter.'],
  ['einzelstueck', 'Einzelstücke', 'Dinge, die nur eine einzige Person vorweisen kann.'],
  ['schnaps', 'Schnapszahlen', 'Genau getroffen. Nicht anfassen.'],
];

function ansichtEhrungen() {
  const bloecke = EHRUNG_ARTEN.map(([id, titel, unter]) => ({ titel, unter, liste: daten.ehrungen.filter((e) => e.id === id) }))
    .filter((b) => b.liste.length)
    .map((b, i) => `<section class="band ${i % 2 ? 'band-tiefer' : 'band-dunkel'}"><div class="band-innen">
      <div class="titel-zeile"><h2 class="titel">${b.titel}</h2><p>${b.unter}</p></div>${urkunden(b.liste)}</div></section>`).join('');
  main.innerHTML = bloecke || '<section class="band band-dunkel"><div class="band-innen"><h1 class="titel">Ehrungen</h1><p class="lead">Noch gibt es nichts zu ehren.</p></div></section>';
}

// ---------- Alle Listen ----------

const wertName = (k) => daten.namen[k] ?? k.split(':')[1].replaceAll('_', ' ');
const katName = (k) => daten.kategorien[k.split(':')[0]] ?? '';

// Alle Spieler mit einem Wert > 0, absteigend; gleiche Werte teilen sich den Platz
function rangliste(wertVon) {
  const liste = daten.spieler.map((sp) => ({ sp, wert: wertVon(sp) })).filter((r) => r.wert > 0)
    .sort((a, b) => b.wert - a.wert || a.sp.name.localeCompare(b.sp.name, 'de'));
  return liste.map((r) => ({ ...r, platz: 1 + liste.filter((x) => x.wert > r.wert).length }));
}

function balken(liste, einheit, hervor, groesster = 0) {
  const max = Math.max(1, groesster, ...liste.map((r) => r.wert));
  return `<ol class="balken">${liste.map((r) => `<li${r.sp.uuid === hervor ? ' class="ich"' : ''}><a href="${profilLink(r.sp.name)}">
    <span class="platz">${r.platz}</span>${kopf(r.sp.uuid, 24)}<span class="name">${esc(r.sp.name)}</span>
    <span class="strich"><span class="f-${farbeVon(r.sp.uuid)}" style="width:${(r.wert / max) * 100}%"></span></span>
    <span class="wert">${esc(fmt.wert(einheit, r.wert))}</span></a></li>`).join('')}</ol>`;
}

function chips(schluessel, zustand) {
  const vorhanden = new Set(schluessel.map((k) => k.split(':')[0]));
  const kats = Object.entries(daten.kategorien).filter(([k]) => vorhanden.has(k));
  if (!kats.some(([k]) => k === zustand.kategorie)) zustand.kategorie = 'alle';
  return [['alle', 'Alle'], ...kats].map(([k, n]) =>
    `<button class="chip" type="button" data-kategorie="${esc(k)}" aria-pressed="${zustand.kategorie === k}">${esc(n)}</button>`).join('')
    + `<input class="suche" type="search" placeholder="Suchen, z. B. Diamant" aria-label="Werte durchsuchen" value="${esc(zustand.suche)}" data-suche>`;
}

// Chips und Suchfeld verdrahten
function verdrahte(el, zustand, neu) {
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-kategorie]');
    if (!b) return;
    zustand.kategorie = b.dataset.kategorie;
    zustand.alle = false;
    for (const c of el.querySelectorAll('[data-kategorie]')) c.setAttribute('aria-pressed', c === b);
    neu();
  });
  el.querySelector('[data-suche]').addEventListener('input', (ev) => {
    zustand.suche = ev.target.value;
    zustand.alle = false;
    neu();
  });
}

function passt(k, zustand) {
  const suche = zustand.suche.trim().toLowerCase();
  return (zustand.kategorie === 'alle' || k.startsWith(`${zustand.kategorie}:`))
    && (!suche || wertName(k).toLowerCase().includes(suche) || katName(k).toLowerCase().includes(suche));
}

const alleSchluessel = () => [...new Set(daten.spieler.flatMap((s) => Object.keys(s.werte).filter((k) => s.werte[k] > 0)))];

function ansichtListen() {
  main.innerHTML = `
    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h1 class="titel">Alle Listen</h1><p>Jeder Wert, den Minecraft mitzählt, als eigene Rangliste. Spaltenkopf anklicken zum Sortieren.</p></div>
        ${umschalter()}
        <ul class="titelchips">${daten.bestenlisten.map((l, i) => `<li><a class="f-${farbeNr(i)}" href="#/listen/${l.id}">${esc(l.titel)}</a></li>`).join('')}</ul>
        <div class="werte-werkzeuge" data-werkzeuge>${chips(alleSchluessel(), listenZustand)}</div>
        <div data-leiste>${sortleiste(listenZustand, [['beteiligung', 'Meiste Mitspieler', 'ab'], ['name', 'Name des Werts', 'auf'], ['vorne', 'Wer vorne ist', 'auf'], ['zahl', 'Zahl', 'ab']]
    .map(([w, n, v]) => `<option value="${w}" data-vorgabe="${v}">${n}</option>`).join(''), 'Wer vorne ist: Name suchen')}</div>
        <div data-werte></div>
      </div>
    </section>`;
  const neu = () => { beschrifte(); zeigeAlleListen(); };
  const beschrifte = verdrahteLeiste(main.querySelector('[data-leiste]'), listenZustand, neu, () => ['name', 'vorne'].includes(listenZustand.sort));
  verdrahte(main.querySelector('[data-werkzeuge]'), listenZustand, neu);
  neu();
}

function zeigeAlleListen() {
  inAdresse(listenZustand, FELDER.listen);
  listenAdresse = location.hash;
  const el = main.querySelector('[data-werte]');
  const z = listenZustand;
  const alle = alleSchluessel().filter((k) => passt(k, z))
    .map((k) => ({ k, liste: rangliste((s) => s.werte[k] ?? 0) }))
    .filter((r) => passtName(r.liste[0].sp.name, z.sp));
  const wertVon = {
    beteiligung: (r) => r.liste.length, name: (r) => wertName(r.k), vorne: (r) => r.liste[0].sp.name,
    zahl: (r) => vergleichswert(daten.einheiten[r.k], r.liste[0].wert),
  }[z.sort] ?? ((r) => r.liste.length);
  const reihen = sortiere(alle, wertVon, z.r, (r) => wertName(r.k));
  if (!reihen.length) { el.innerHTML = '<p class="leer">Dazu gibt es keine Werte.</p>'; return; }
  const sichtbar = z.alle ? reihen : reihen.slice(0, ZEILEN_ANFANG);
  el.innerHTML = `
    <div class="tabelle-huelle"><table>
      <thead><tr>${kopfzelle(z, 'name', 'Wert', 'auf')}${kopfzelle(z, 'vorne', 'Vorne', 'auf')}${kopfzelle(z, 'zahl', 'Zahl', 'ab', 'zahl')}</tr></thead>
      <tbody>${sichtbar.map(({ k, liste }) => `<tr>
        <td><a href="#/listen/wert/${encodeURIComponent(k)}">${esc(wertName(k))}</a><span class="kat">${esc(katName(k))}</span></td>
        <td>${esc(liste[0].sp.name)}</td><td class="zahl">${esc(fmt.wert(daten.einheiten[k], liste[0].wert))}</td></tr>`).join('')}</tbody>
    </table></div>
    ${reihen.length > sichtbar.length ? `<p class="mehr"><button class="knopf hell" type="button" data-alle>Alle ${reihen.length} zeigen</button></p>` : ''}`;
  verdrahteKoepfe(el, z, () => { main.querySelector('[data-sortwahl]').value = z.sort; main.querySelector('[data-richtung]').textContent = richtungText(z, ['name', 'vorne'].includes(z.sort)); zeigeAlleListen(); });
  el.querySelector('[data-alle]')?.addEventListener('click', () => { z.alle = true; zeigeAlleListen(); });
}

const ERHALTEN_ZAEHLT = 'Aufgesammelt minus selbst weggeworfen. Glück zählt mit. Geschenktes und nach dem Tod wieder Eingesammeltes auch – direkt aus der Kiste Genommenes nicht.';
const querverweis = `<p class="zaehlt">Wie viele Edelsteine dabei raussprangen, steht unter <a href="#/listen/wert/${encodeURIComponent(ERHALTEN)}">Diamanten erhalten →</a></p>`;

function zeigeRangseite({ titel, unter, spruch, zaehlt, marke = '' }) {
  setzeTitel(titel);
  main.innerHTML = `<section class="band band-dunkel"><div class="band-innen">
    <a class="zurueck hell" href="${esc(listenAdresse)}">← Alle Listen</a>
    <div class="titel-zeile"><h1 class="titel">${esc(titel)}</h1><p>${esc(unter)}</p></div>
    ${spruch ? `<p class="lead rangspruch">${esc(spruch)}</p>` : ''}${zaehlt ? `<p class="zaehlt"><b>So wird gezählt:</b> ${esc(zaehlt)}</p>` : ''}${marke}
    <div data-leiste>${sortleiste(rangZustand)}</div><div data-rang></div></div></section>`;
}

// Rangliste in gewählter Richtung und nach Namen gefiltert; die Platznummer bleibt die echte
function zeigeRang(liste, einheit) {
  const neu = () => {
    beschrifte();
    inAdresse(rangZustand, FELDER.rang);
    const reihen = liste.filter((r) => passtName(r.sp.name, rangZustand.sp));
    if (rangZustand.r === 'auf') reihen.reverse();
    // Balkenlänge immer an der ganzen Liste gemessen, auch wenn nur ein Name übrig ist
    main.querySelector('[data-rang]').innerHTML = reihen.length ? balken(reihen, einheit, ich?.uuid, Math.max(...liste.map((r) => r.wert))) : '<p class="leer">Kein Name passt.</p>';
  };
  const beschrifte = verdrahteLeiste(main.querySelector('[data-leiste]'), rangZustand, neu);
  neu();
}

function ansichtTitelliste(id) {
  const l = daten.bestenlisten.find((x) => x.id === id);
  if (!l) { ansichtListen(); return; }
  const liste = l.eintraege.map((e, i) => ({ sp: spielerVon(e.uuid), wert: e.wert, platz: i + 1 })).filter((r) => r.sp);
  zeigeRangseite({ titel: l.titel, unter: l.unter, spruch: l.spruch, zaehlt: l.zaehlt, marke: abzeichenZeile(l) + (l.id === 'diamantenbank' ? querverweis : '') });
  zeigeRang(liste, l.einheit);
}

function ansichtWertliste(k) {
  const liste = k.includes(':') ? rangliste((s) => s.werte[k] ?? 0) : [];
  if (!liste.length) { ansichtListen(); return; }
  zeigeRangseite({ titel: wertName(k), unter: `${katName(k)} · ${zeitraumText()}`, zaehlt: k === ERHALTEN ? ERHALTEN_ZAEHLT : undefined });
  zeigeRang(liste, daten.einheiten[k]);
}

function tagesSaeulen(tage, uuid) {
  // In „Allzeit“ liegen Wochen ohne Server zwischen den Seasons – leere Tage weglassen
  if (ansicht === 'allzeit') tage = tage.filter((t) => Object.keys(t.min).length || (!uuid && t.anonym));
  if (!tage.length) return '<p class="leer">Noch keine Spielzeit.</p>';
  const werte = tage.map((t) => (uuid ? t.min[uuid] ?? 0 : Object.values(t.min).reduce((a, b) => a + b, t.anonym ?? 0)));
  const max = Math.max(1, ...werte);
  const saeulen = tage.map((t, i) => {
    const d = new Date(`${t.datum}T12:00:00`);
    const we = d.getDay() === 0 || d.getDay() === 6;
    const titel = `${datumKurz.format(d)}: ${werte[i] ? fmt.minuten(werte[i]) : 'niemand online'}`;
    return `<a class="tag${we ? ' wochenende' : ''}" href="#/tagebuch/${t.datum}" title="${esc(titel)}" aria-label="${esc(titel)}">
      <span class="saeule" style="height:${(werte[i] / max) * 100}%"></span><small>${d.getDate()}.</small></a>`;
  }).join('');
  const summeMin = werte.reduce((a, b) => a + b, 0);
  const bester = werte.indexOf(Math.max(...werte));
  return `<div class="tage">${saeulen}</div>
    <p class="tage-legende">${summeMin ? `Zusammen ${esc(fmt.minuten(summeMin))} gespielt. Am meisten am ${esc(datumLang.format(new Date(`${tage[bester].datum}T12:00:00`)))}: ${esc(fmt.minuten(werte[bester]))} an einem Tag.` : 'Noch keine Spielzeit.'}</p>`;
}

function zeigeStatus() {
  const el = main.querySelector('[data-status]');
  if (!el) return;
  const koepfe = [...online].slice(0, 8).map((u) => spielerVon(u)).filter(Boolean)
    .map((sp) => kopf(sp.uuid, 24, sp.name)).join('');
  el.innerHTML = `<span class="punkt${online.size ? ' an' : ''}"></span>
    <span>${online.size ? `${online.size} Spieler online` : 'Gerade niemand online'}</span>
    ${koepfe ? `<span class="status-koepfe">${koepfe}</span>` : ''}
    <span>Stand ${esc(uhrzeit.format(new Date(daten.server.stand)))} Uhr</span>`;
}

function zeigeOnline() {
  const el = main.querySelector('[data-online]');
  if (!el) return;
  const zahlEl = main.querySelector('[data-online-zahl]');
  if (zahlEl) zahlEl.textContent = online.size;
  main.querySelector('[data-online-punkt]')?.classList.toggle('an', online.size > 0);
  const liste = [...online].map(spielerVon).filter(Boolean);
  el.innerHTML = liste.length
    ? `<ul class="online-liste">${liste.map((sp) => `<li><a href="${profilLink(sp.name)}">${kopf(sp.uuid, 32)}${esc(sp.name)}</a></li>`).join('')}</ul>`
    : '<p class="leer">Gerade ist niemand online. Die Welt schläft.</p>';
}

function ereignisZeile(e, neu = false) {
  const d = new Date(e.zeit);
  const heute = new Date().toDateString() === d.toDateString();
  const zeit = heute ? uhrzeit.format(d) : `${datumKurz.format(d)}`;
  return `<li${neu ? ' class="neu"' : ''}>${symbol(e.typ)}<span>${esc(e.text)}</span><time datetime="${esc(e.zeit)}">${esc(zeit)}</time></li>`;
}

function zeigeEreignisse() {
  const el = main.querySelector('[data-ereignisse]');
  if (!el) return;
  el.innerHTML = ereignisse.length ? ereignisse.slice(0, 12).map((e) => ereignisZeile(e)).join('') : '<li class="leer">Noch nichts passiert.</li>';
}

let faktIndex = -1;
function zeigeFakt() {
  const el = main.querySelector('[data-fakt]');
  if (!el || !daten.fakten.length) return;
  let neu = Math.floor(Math.random() * daten.fakten.length);
  if (daten.fakten.length > 1 && neu === faktIndex) neu = (neu + 1) % daten.fakten.length;
  faktIndex = neu;
  el.textContent = daten.fakten[neu];
  el.classList.remove('wechsel');
  void el.offsetWidth;
  el.classList.add('wechsel');
}

// ---------- Spielerliste ----------

function ansichtSpieler() {
  const optionen = (liste) => liste.map(([w, n, v = 'ab']) => `<option value="${esc(w)}" data-vorgabe="${v}">${esc(n)}</option>`).join('');
  const schluessel = alleSchluessel().sort((a, b) => wertName(a).localeCompare(wertName(b), 'de'));
  const auswahl = optionen([['custom:play_time', 'Spielzeit'], ['name', 'Name', 'auf'], ['zuletzt', 'Zuletzt online'], ...PROFILZAHLEN.filter((p) => p.id !== 'spielzeit').map((p) => [p.id, p.name])])
    + Object.entries(daten.kategorien).map(([kat, name]) => {
      const teil = schluessel.filter((k) => k.startsWith(`${kat}:`) && k !== 'custom:play_time');
      return teil.length ? `<optgroup label="${esc(name)}">${optionen(teil.map((k) => [k, wertName(k)]))}</optgroup>` : '';
    }).join('');
  main.innerHTML = `
    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h1 class="titel">Spieler</h1><p>${daten.spieler.length} Spieler · ${esc(zeitraumText())}. Nach jedem Wert sortierbar.</p></div>
        ${umschalter()}
        <div data-leiste>${sortleiste(spielerZustand, auswahl)}</div>
        <div data-raster></div>
      </div>
    </section>`;
  // unbekannter Wert aus einem alten Link: zurück zur Spielzeit
  if (![...main.querySelectorAll('[data-sortwahl] option')].some((o) => o.value === spielerZustand.sort)) spielerZustand.sort = 'custom:play_time';
  const neu = () => { beschrifte(); zeigeSpielerraster(); };
  const beschrifte = verdrahteLeiste(main.querySelector('[data-leiste]'), spielerZustand, neu, () => spielerZustand.sort === 'name');
  neu();
}

function zeigeSpielerraster() {
  inAdresse(spielerZustand, FELDER.spieler);
  const z = spielerZustand;
  const profil = PROFILZAHLEN.find((p) => p.id === z.sort);
  let wertVon;
  let zeige;
  if (z.sort === 'name') {
    wertVon = (sp) => sp.name;
    zeige = (sp) => fmt.zeit(sp.werte['custom:play_time'] ?? 0);
  } else if (z.sort === 'zuletzt') {
    wertVon = (sp) => (online.has(sp.uuid) ? Number.MAX_SAFE_INTEGER : sp.zuletzt ? Date.parse(sp.zuletzt) : null);
    zeige = (sp) => (online.has(sp.uuid) ? 'online' : fmt.vor(sp.zuletzt));
  } else if (profil) {
    wertVon = (sp) => profil.wert(sp.werte);
    zeige = (sp) => `${profil.zeige(profil.wert(sp.werte))}${z.sort === 'spielzeit' ? '' : ` · ${profil.name}`}`;
  } else {
    wertVon = (sp) => sp.werte[z.sort] ?? 0;
    zeige = (sp) => fmt.wert(daten.einheiten[z.sort], sp.werte[z.sort] ?? 0);
  }
  const liste = sortiere(daten.spieler.filter((sp) => passtName(sp.name, z.sp)), wertVon, z.r, (sp) => sp.name);
  main.querySelector('[data-raster]').innerHTML = liste.length ? `<ul class="spielerraster">${liste.map((sp) => `
    <li><a href="${profilLink(sp.name)}">${kopf(sp.uuid, 56)}
      <span><b>${esc(sp.name)}</b>
      <small><span class="punkt${online.has(sp.uuid) ? ' an' : ''}"></span>${esc(zeige(sp))}</small></span>
    </a></li>`).join('')}</ul>` : '<p class="leer">Kein Name passt.</p>';
}

// ---------- Profil ----------

function ansichtProfil(name, gegenName) {
  const finde = (n) => daten.spieler.find((s) => s.name.toLowerCase() === String(n ?? '').toLowerCase());
  const sp = finde(name);
  if (!sp) {
    main.innerHTML = `<section class="band band-dunkel"><div class="band-innen">
      <h1 class="titel">Nicht gefunden</h1>
      <p class="lead">Einen Spieler „${esc(name)}“ gibt es hier nicht – vielleicht hat er sich ausgeblendet.</p>
      <p class="mehr"><a class="knopf hell" href="#/spieler">Alle Spieler</a></p></div></section>`;
    return;
  }
  let gegen = finde(gegenName);
  if (gegen === sp) gegen = undefined;
  setzeTitel(gegen ? `${sp.name} gegen ${gegen.name}` : sp.name);
  const farbe = farbeVon(sp.uuid);
  const sprueche = daten.sprueche[sp.uuid] ?? [];
  const eigene = daten.ehrungen.filter((e) => e.uuid === sp.uuid);
  const titelVon = Object.fromEntries(daten.bestenlisten.map((l) => [l.id, l.titel]));
  const istOnline = online.has(sp.uuid);
  const andere = daten.spieler.filter((s) => s !== sp);
  const zahlen = PROFILZAHLEN.map((z) => {
    const w = z.wert(sp.werte);
    const r = rang(daten.spieler, z.wert, sp.uuid);
    let zusatz = r ? `<br><em>Platz ${r} von ${daten.spieler.length}</em>` : '';
    if (gegen) {
      const g = z.wert(gegen.werte);
      zusatz = `<br><em>${esc(gegen.name)}: ${esc(z.zeige(g))}${w > g ? ' · vorne' : ''}</em>`;
    }
    return `<div class="zahlblock f-${z.farbe}"><b>${esc(z.zeige(w))}</b><span>${esc(z.name)}${zusatz}</span></div>`;
  }).join('');

  main.innerHTML = `
    <section class="band f-${farbe}">
      <div class="band-innen">
        <a class="zurueck" href="#/spieler">← Alle Spieler</a>
        <div class="profil-kopf">
          ${kopf(sp.uuid, 168, `Kopf von ${sp.name}`)}
          <div>
            <h1>${esc(sp.name)}</h1>
            <p class="meta">
              <span><span class="punkt${istOnline ? ' an' : ''}"></span>${istOnline ? 'Gerade online' : `Zuletzt online ${esc(fmt.vor(sp.zuletzt))}`}</span>
              ${sp.erstesMal ? `<span>Dabei seit ${esc(datumLang.format(new Date(sp.erstesMal)))}</span>` : ''}
            </p>
            ${andere.length ? `<label class="vergleich">Vergleichen mit
              <select data-vergleich><option value="">allen</option>${andere.map((s) => `<option value="${esc(s.name)}"${s === gegen ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
            ${umschalter('hell')}
          </div>
        </div>
      </div>
    </section>

    ${!gegen && sprueche.length ? `
    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Was man so hört</h2></div>
        <ul class="sprueche">${sprueche.map((s, i) => `
          <li class="f-${farbeNr(i + 1)}"><small>${esc(titelVon[s.liste] ?? '')}${s.rang ? ` · Platz ${s.rang}` : ''}</small>${esc(s.text)}</li>`).join('')}
        </ul>
      </div>
    </section>` : ''}

    ${!gegen && eigene.length ? `
    <section class="band band-tiefer">
      <div class="band-innen"><div class="titel-zeile"><h2 class="titel">Ehrungen</h2></div>${urkunden(eigene)}</div>
    </section>` : ''}

    <section class="band band-tiefer">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">${gegen ? `Gegen ${esc(gegen.name)}` : 'Auf einen Blick'}</h2></div>
        <div class="profilzahlen">${zahlen}</div>
      </div>
    </section>

    ${!gegen && daten.tage.length ? `
    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Spielzeit pro Tag</h2></div>
        ${tagesSaeulen(daten.tage, sp.uuid)}
      </div>
    </section>` : ''}

    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h2 class="titel">Alle Werte</h2><p>${gegen ? 'Wert für Wert nebeneinander.' : 'Zeile anklicken: alle Spieler im Vergleich.'}</p></div>
        ${gegen ? '<p class="bilanz" data-bilanz></p>' : ''}
        <div class="werte-werkzeuge" data-werkzeuge></div>
        <div data-werte></div>
      </div>
    </section>`;

  main.querySelector('[data-vergleich]')?.addEventListener('change', (ev) => {
    profilZustand.wer = 'alle';
    location.hash = ev.target.value ? `${profilLink(sp.name)}/vs/${encodeURIComponent(ev.target.value)}` : profilLink(sp.name);
  });
  const schluessel = [...new Set([...Object.keys(sp.werte), ...Object.keys(gegen?.werte ?? {})])].filter((k) => (sp.werte[k] ?? 0) > 0 || (gegen?.werte[k] ?? 0) > 0);
  const werkzeuge = main.querySelector('[data-werkzeuge]');
  werkzeuge.innerHTML = chips(schluessel, profilZustand);
  const neu = () => (gegen ? zeigeVergleich(sp, gegen, schluessel) : zeigeWerte(sp, schluessel));
  verdrahte(werkzeuge, profilZustand, neu);
  neu();
}

function tabelle(el, reihen, kopfzeile, zeileHtml, nochmal) {
  if (!reihen.length) { el.innerHTML = '<p class="leer">Dazu gibt es keine Werte.</p>'; return; }
  const sichtbar = profilZustand.alle ? reihen : reihen.slice(0, ZEILEN_ANFANG);
  el.innerHTML = `
    <div class="tabelle-huelle"><table><thead><tr>${kopfzeile}</tr></thead><tbody>${sichtbar.map(zeileHtml).join('')}</tbody></table></div>
    ${reihen.length > sichtbar.length ? `<p class="mehr"><button class="knopf hell" type="button" data-alle>Alle ${reihen.length} zeigen</button></p>` : ''}`;
  el.querySelector('[data-alle]')?.addEventListener('click', () => { profilZustand.alle = true; nochmal(); });
}

// ohne Spaltenwahl: nach Kategorie, dann Name; sonst nach der gewählten Spalte
function sortiert(schluessel, spalten) {
  const gefiltert = schluessel.filter((k) => passt(k, profilZustand))
    .sort((a, b) => katName(a).localeCompare(katName(b), 'de') || wertName(a).localeCompare(wertName(b), 'de'));
  const wertVon = profilZustand.sort === 'name' ? wertName : spalten[profilZustand.sort];
  return wertVon ? sortiere(gefiltert, wertVon, profilZustand.r, wertName) : gefiltert;
}

function zeigeWerte(sp, schluessel) {
  const el = main.querySelector('[data-werte]');
  inAdresse(profilZustand, FELDER.profil);
  const zahlVon = (k) => vergleichswert(daten.einheiten[k], sp.werte[k] ?? 0);
  const platzVon = (k) => rangliste((s) => s.werte[k] ?? 0).find((r) => r.sp === sp)?.platz;
  tabelle(el, sortiert(schluessel, { zahl: zahlVon, platz: platzVon }),
    kopfzelle(profilZustand, 'name', 'Wert', 'auf') + kopfzelle(profilZustand, 'zahl', 'Zahl', 'ab', 'zahl') + kopfzelle(profilZustand, 'platz', 'Platz', 'auf', 'zahl'),
    (k) => {
      const liste = rangliste((s) => s.werte[k] ?? 0);
      const p = liste.find((r) => r.sp === sp)?.platz;
      const offen = profilZustand.offen === k;
      return `<tr><td><button class="zeilenknopf" type="button" data-offen="${esc(k)}" aria-expanded="${offen}">${esc(wertName(k))}</button><span class="kat">${esc(katName(k))}</span></td>
        <td class="zahl">${esc(fmt.wert(daten.einheiten[k], sp.werte[k]))}</td>
        <td class="zahl${p === 1 ? ' rang-1' : ''}">${p} von ${liste.length}</td></tr>
        ${offen ? `<tr class="aufgeklappt"><td colspan="3">${balken(liste, daten.einheiten[k], sp.uuid)}</td></tr>` : ''}`;
    },
    () => zeigeWerte(sp, schluessel));
  verdrahteKoepfe(el, profilZustand, () => zeigeWerte(sp, schluessel));
  for (const b of el.querySelectorAll('[data-offen]')) {
    b.addEventListener('click', () => {
      profilZustand.offen = profilZustand.offen === b.dataset.offen ? null : b.dataset.offen;
      zeigeWerte(sp, schluessel);
      el.querySelector(`[data-offen="${CSS.escape(b.dataset.offen)}"]`)?.focus({ preventScroll: true });
    });
  }
}

function zeigeVergleich(a, b, schluessel) {
  const el = main.querySelector('[data-werte]');
  const wert = (s, k) => s.werte[k] ?? 0;
  const vorneA = schluessel.filter((k) => wert(a, k) > wert(b, k));
  const vorneB = schluessel.filter((k) => wert(b, k) > wert(a, k));
  const bilanz = main.querySelector('[data-bilanz]');
  const knopf = (id, text) => `<button class="chip" type="button" data-wer="${id}" aria-pressed="${profilZustand.wer === id}">${esc(text)}</button>`;
  bilanz.innerHTML = knopf('alle', 'Alle Werte') + knopf('a', `${a.name} vorne: ${vorneA.length}`) + knopf('b', `${b.name} vorne: ${vorneB.length}`);
  for (const k of bilanz.querySelectorAll('[data-wer]')) {
    k.addEventListener('click', () => { profilZustand.wer = k.dataset.wer; profilZustand.alle = false; zeigeVergleich(a, b, schluessel); });
  }
  const basis = profilZustand.wer === 'a' ? vorneA : profilZustand.wer === 'b' ? vorneB : schluessel;
  const zelle = (s, gegen, k) => `<td class="zahl${wert(s, k) > wert(gegen, k) ? ' rang-1' : ''}">${esc(fmt.wert(daten.einheiten[k], wert(s, k)))}</td>`;
  inAdresse(profilZustand, FELDER.profil);
  const von = (s) => (k) => vergleichswert(daten.einheiten[k], wert(s, k));
  tabelle(el, sortiert(basis, { a: von(a), b: von(b) }),
    kopfzelle(profilZustand, 'name', 'Wert', 'auf') + kopfzelle(profilZustand, 'a', a.name, 'ab', 'zahl') + kopfzelle(profilZustand, 'b', b.name, 'ab', 'zahl'),
    (k) => `<tr><td><a href="#/listen/wert/${encodeURIComponent(k)}">${esc(wertName(k))}</a><span class="kat">${esc(katName(k))}</span></td>${zelle(a, b, k)}${zelle(b, a, k)}</tr>`,
    () => zeigeVergleich(a, b, schluessel));
  verdrahteKoepfe(el, profilZustand, () => zeigeVergleich(a, b, schluessel));
}

// ---------- Tagebuch ----------

const MS_STUNDE = 3600000;
// Ein Spielabend läuft von 06:00 bis 06:00 am Folgetag
const abendStart = (datum) => new Date(`${datum}T06:00:00`).getTime();

function ansichtTagebuch(datum) {
  // nur Tage, zu denen Sitzungen geliefert werden (der Dienst schickt die letzten 30 Tage)
  const mitSitzung = new Set(daten.sitzungen.map((s) => s.start.slice(0, 10)));
  const tage = daten.tage.filter((t) => Object.values(t.min).some((m) => m > 0) && mitSitzung.has(t.datum)).map((t) => t.datum);
  if (!tage.length) {
    main.innerHTML = '<section class="band band-dunkel"><div class="band-innen"><h1 class="titel">Tagebuch</h1><p class="lead">Noch keine Sitzungen.</p></div></section>';
    return;
  }
  if (!tage.includes(datum)) datum = tage.at(-1);
  const i = tage.indexOf(datum);
  const von = abendStart(datum);
  const bis = von + 24 * MS_STUNDE;
  const jetzt = Date.now();

  const proSpieler = new Map();
  for (const s of daten.sitzungen) {
    const a = new Date(s.start).getTime();
    const e = s.ende ? new Date(s.ende).getTime() : jetzt;
    if (e <= von || a >= bis) continue;
    if (!proSpieler.has(s.uuid)) proSpieler.set(s.uuid, []);
    proSpieler.get(s.uuid).push({ a: Math.max(a, von), e: Math.min(e, bis), laeuft: !s.ende });
  }
  const zeilen = [...proSpieler].map(([uuid, sitz]) => ({ sp: spielerVon(uuid), sitz })).filter((z) => z.sp)
    .sort((x, y) => Math.min(...x.sitz.map((s) => s.a)) - Math.min(...y.sitz.map((s) => s.a)));

  let a0 = Math.min(...zeilen.flatMap((z) => z.sitz.map((s) => s.a)));
  let e0 = Math.max(...zeilen.flatMap((z) => z.sitz.map((s) => s.e)));
  a0 = Math.floor(a0 / MS_STUNDE) * MS_STUNDE;
  e0 = Math.max(Math.ceil(e0 / MS_STUNDE) * MS_STUNDE, a0 + 4 * MS_STUNDE);
  const spanne = e0 - a0;
  const stunden = spanne / MS_STUNDE;
  const schmal = matchMedia('(max-width: 560px)').matches;
  const schritt = stunden > (schmal ? 6 : 10) ? (schmal && stunden > 12 ? 3 : 2) : 1;
  const pos = (t) => ((t - a0) / spanne) * 100;

  let marken = '';
  for (let t = a0; t <= e0; t += schritt * MS_STUNDE) marken += `<span style="left:${pos(t)}%">${new Date(t).getHours()}</span>`;

  main.innerHTML = `
    <section class="band band-dunkel">
      <div class="band-innen">
        <div class="titel-zeile"><h1 class="titel">Tagebuch</h1><p>Wer war wann online – ein Spielabend geht bis 6 Uhr morgens.</p></div>
        <div class="tagwahl">
          <a class="knopf hell" href="#/tagebuch/${tage[i - 1] ?? ''}" ${i ? '' : 'aria-disabled="true" tabindex="-1" style="visibility:hidden"'} aria-label="Vorheriger Tag">←</a>
          <strong>${esc(datumLang.format(new Date(`${datum}T12:00:00`)))}</strong>
          <a class="knopf hell" href="#/tagebuch/${tage[i + 1] ?? ''}" ${i < tage.length - 1 ? '' : 'aria-disabled="true" tabindex="-1" style="visibility:hidden"'} aria-label="Nächster Tag">→</a>
        </div>
        <div class="zeitachse" style="--stunde:${100 / stunden}%">
          <div class="zeitachse-kopf"><span>Spieler</span><div class="stunden">${marken}</div><span>Summe</span></div>
          ${zeilen.map(({ sp, sitz }) => {
            const farbe = farbeVon(sp.uuid);
            const min = Math.round(sitz.reduce((s, x) => s + (x.e - x.a), 0) / 60000);
            return `<div class="zeitachse-zeile">
              <a href="${profilLink(sp.name)}">${kopf(sp.uuid, 24, sp.name)}<span>${esc(sp.name)}</span></a>
              <div class="bahn">${sitz.map((x) => `<span class="sitzung f-${farbe}${x.laeuft ? ' laeuft' : ''}" style="left:${pos(x.a)}%;width:${pos(x.e) - pos(x.a)}%"
                title="${esc(`${uhrzeit.format(new Date(x.a))}–${x.laeuft ? 'jetzt' : uhrzeit.format(new Date(x.e))}`)}"></span>`).join('')}</div>
              <span class="summe">${esc(fmt.minuten(min))}</span>
            </div>`;
          }).join('')}
        </div>
      </div>
    </section>`;
}

// ---------- Schnee ----------

function startSchnee(canvas) {
  if (!canvas) return;
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d');
  let flocken = [];
  const dpr = Math.min(devicePixelRatio || 1, 2);
  function groesse() {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    const anzahl = Math.round((r.width * r.height) / 9000);
    flocken = Array.from({ length: anzahl }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      g: (Math.random() < 0.7 ? 2 : 4) * dpr, v: (0.15 + Math.random() * 0.35) * dpr, p: Math.random() * Math.PI * 2,
    }));
  }
  function malen() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const f of flocken) {
      ctx.fillStyle = f.g > 2 * dpr ? 'rgba(238,242,255,0.55)' : 'rgba(238,242,255,0.3)';
      ctx.fillRect(Math.round(f.x), Math.round(f.y), f.g, f.g);
    }
  }
  function schritt() {
    if (!canvas.isConnected) return;
    for (const f of flocken) {
      f.y += f.v;
      f.p += 0.01;
      f.x += Math.sin(f.p) * 0.2 * dpr;
      if (f.y > canvas.height) { f.y = -f.g; f.x = Math.random() * canvas.width; }
    }
    malen();
    requestAnimationFrame(schritt);
  }
  groesse();
  if (ruhig) { malen(); return; }
  new ResizeObserver(groesse).observe(canvas);
  requestAnimationFrame(schritt);
}

// ---------- Besucher (nur Verwaltung; der Server liefert die Zahlen sonst an niemanden) ----------

const wann = (iso) => `${datumKurz.format(new Date(iso))} ${uhrzeit.format(new Date(iso))}`;

async function ansichtBesucher() {
  let b;
  try {
    const antwort = await fetch('/api/besuche', { cache: 'no-store' });
    if (!antwort.ok) { location.hash = '#/'; return; }
    b = await antwort.json();
  } catch { location.hash = '#/'; return; }
  if (!location.hash.startsWith('#/besucher')) return; // inzwischen weitergeklickt
  setzeTitel('Besucher');
  const personen = [...b.personen, ...(b.ohneName ? [{ name: 'Ohne Namen (ausgeblendet oder nie gespielt)', ...b.ohneName }] : [])];
  const tabelle = (kopfzeile, zeilen) => (zeilen.length
    ? `<div class="tabelle-huelle"><table><thead><tr>${kopfzeile.map((k) => `<th scope="col">${k}</th>`).join('')}</tr></thead>
      <tbody>${zeilen.map((z) => `<tr>${z.map((w) => `<td>${esc(w)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    : '<p class="lead">Noch kein Besuch gezählt.</p>');
  main.innerHTML = `<section class="band band-dunkel"><div class="band-innen">
    <div class="titel-zeile"><h1 class="titel">Besucher</h1><p>Letzte 90 Tage, nur für dich sichtbar. Ein Aufruf ist einmal Seite laden.</p></div>
    <h2 class="besucher-titel">Wer war da</h2>
    ${tabelle(['Name', 'Anmeldungen', 'Aufrufe', 'Zuletzt'], personen.map((p) => [p.name, fmt.anzahl(p.anmeldungen), fmt.anzahl(p.aufrufe), wann(p.zuletzt)]))}
    <h2 class="besucher-titel">Pro Tag</h2>
    ${tabelle(['Tag', 'Aufrufe', 'Anmeldungen', 'Personen'], b.tage.map((t) => [datumKurz.format(new Date(`${t.datum}T12:00:00`)), fmt.anzahl(t.aufrufe), fmt.anzahl(t.anmeldungen), `${t.personen}${t.ohneName ? ' + ohne Namen' : ''}`]))}
  </div></section>`;
}

// ---------- Admin-Bereich (der Server liefert die Daten nur an das Admin-Konto) ----------

async function ansichtAdmin() {
  let a, modul;
  try {
    const antwort = await fetch('/api/admin', { cache: 'no-store' });
    if (!antwort.ok) { location.hash = '#/'; return; }
    [a, modul] = await Promise.all([antwort.json(), import('./admin-ansicht.js')]);
  } catch { location.hash = '#/'; return; }
  if (!location.hash.startsWith('#/admin')) return; // inzwischen weitergeklickt
  setzeTitel('Admin');
  const oben = window.scrollY;
  // Anti-Cheat kennt nur Namen, deshalb die Team-Konten in Namen übersetzen
  const teams = (daten.teams?.liste ?? []).map((t) => ({ kuerzel: t.kuerzel, name: t.name, konten: t.konten.map((u) => spielerVon(u)?.name).filter(Boolean) }));
  modul.zeigeAdmin(main, a, { liste: teams });
  window.scrollTo(0, oben);
}

// ---------- Bauwerke ----------

let woAnfrage = ''; // bleibt beim Wechsel zwischen den Reitern stehen

function starteSuche(stand) {
  const feld = main.querySelector('[data-wo]');
  const zeige = () => {
    woAnfrage = feld.value;
    main.querySelector('[data-treffer]').innerHTML = trefferHtml(stand.bauwerke, woAnfrage, stand.karte);
  };
  feld.value = woAnfrage;
  feld.addEventListener('input', zeige);
  for (const knopf of main.querySelectorAll('[data-kategorie]')) {
    knopf.addEventListener('click', () => { feld.value = knopf.dataset.kategorie; zeige(); });
  }
  zeige();
}

async function ansichtBauwerke(art) {
  let stand;
  try {
    const antwort = await fetch('/api/bauwerke', { cache: 'no-store' });
    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
    stand = await antwort.json();
  } catch { stand = { bauwerke: [], karte: false }; }
  if (!location.hash.startsWith('#/bauwerke')) return; // inzwischen weitergeklickt
  main.innerHTML = bauwerkeHtml(stand, ['farm', 'gebaeude', 'wo'].includes(art) ? art : 'alle');
  if (art === 'wo') starteSuche(stand);
}

// ---------- Updates ----------

async function ansichtUpdates() {
  let updates = [];
  try {
    const antwort = await fetch('/api/updates', { cache: 'no-store' });
    if (antwort.ok) ({ updates } = await antwort.json());
  } catch { /* leere Seite */ }
  if (!location.hash.startsWith('#/updates')) return; // inzwischen weitergeklickt
  main.innerHTML = updatesHtml(updates);
}

// ---------- Achievements (der Server liefert nur die eigenen Daten, oder alle, wenn freigegeben) ----------

async function ansichtAchievements() {
  let a;
  try {
    const antwort = await fetch('/api/achievements', { cache: 'no-store' });
    if (!antwort.ok) { location.hash = '#/'; return; }
    a = await antwort.json();
  } catch { location.hash = '#/'; return; }
  if (!location.hash.startsWith('#/achievements')) return; // inzwischen weitergeklickt
  zeigeAchievements(main, a, { esc, name: (u) => spielerVon(u)?.name ?? 'Unbekannt' });
}

// ---------- Ablauf ----------

function zeichne({ fokus = false } = {}) {
  if (!daten) return;
  const { teile: [bereich, a, b, c], p } = liesHash(location.hash);
  if (bereich === 'datenschutz') { location.replace('/datenschutz'); return; }
  if (bereich === 'spieler') ausAdresse(a ? profilZustand : spielerZustand, a ? FELDER.profil : FELDER.spieler, p);
  else if (bereich === 'listen') ausAdresse(a ? rangZustand : listenZustand, a ? FELDER.rang : FELDER.listen, p);
  if (bereich === 'listen' && !a) listenAdresse = location.hash;
  setzeTitel('');
  if (bereich === 'spieler' && a) { markiereNavi('spieler'); ansichtProfil(a, b === 'vs' ? c : undefined); }
  else if (bereich === 'spieler') { markiereNavi('spieler'); setzeTitel('Spieler'); ansichtSpieler(); }
  else if (bereich === 'teams' && daten.teams) { markiereNavi('teams'); setzeTitel('Teams'); ansichtTeams(); }
  else if (bereich === 'bauwerke') { markiereNavi('bauwerke'); setzeTitel('Bauwerke'); ansichtBauwerke(a); }
  else if (bereich === 'updates') { markiereNavi('updates'); setzeTitel('Updates'); ansichtUpdates(); }
  else if (bereich === 'achievements') { markiereNavi('achievements'); setzeTitel('Achievements'); ansichtAchievements(); }
  else if (bereich === 'momente') { markiereNavi('momente'); setzeTitel('Große Momente'); ansichtMomente(); }
  else if (bereich === 'ehrungen') { markiereNavi('ehrungen'); setzeTitel('Ehrungen'); ansichtEhrungen(); }
  else if (bereich === 'listen') {
    markiereNavi('listen'); setzeTitel('Alle Listen');
    if (a === 'wert' && b) ansichtWertliste(b);
    else if (a) ansichtTitelliste(a);
    else ansichtListen();
  } else if (bereich === 'besucher') { markiereNavi('besucher'); ansichtBesucher(); }
  else if (bereich === 'admin') { markiereNavi('admin'); ansichtAdmin(); }
  else if (bereich === 'tagebuch') { markiereNavi('tagebuch'); setzeTitel('Tagebuch'); ansichtTagebuch(a); }
  else { markiereNavi('uebersicht'); ansichtUebersicht(); }
  if (fokus) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
}

// Anmeldung abgelaufen oder von der Whitelist genommen → zur Anmeldeseite
async function laden() {
  const antwort = await fetch(`/api/daten?ansicht=${ansicht}`, { cache: 'no-store' });
  if (antwort.status === 401) { location.reload(); throw new Error('nicht angemeldet'); }
  if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
  daten = ergaenze(await antwort.json());
  // der Reiter erscheint nur, wenn der Server die Teams mitschickt (bis zur Freigabe nur an die Verwaltung)
  document.querySelector('[data-navi="teams"]').hidden = !daten.teams;
  online = new Set(daten.server.online);
  ereignisse = daten.ereignisse;
}

async function ladeIch() {
  try {
    const antwort = await fetch('/api/ich', { cache: 'no-store' });
    if (!antwort.ok) return;
    ich = await antwort.json();
  } catch { return; /* lokale Vorschau ohne Anmeldung */ }
  const eigen = daten.spieler.find((s) => s.uuid === ich.uuid);
  document.querySelector('.navi').insertAdjacentHTML('beforeend',
    `${ich.admin ? '<details class="gruppe" name="menue"><summary>Admin</summary><div class="unter"><a href="#/admin" data-navi="admin">Server</a><a href="#/besucher" data-navi="besucher">Besucher</a></div></details>' : ''}${eigen ? `<a href="${profilLink(eigen.name)}">Ich</a>` : ''}<form method="post" action="/abmelden"><button type="submit">Abmelden</button></form>`);
}

// Neu zeichnen nur bei neuem Stand, und nicht unter den Fingern wegrendern
async function nachladen() {
  const vorher = daten.server.stand;
  try { await laden(); } catch { return; }
  if (daten.server.stand === vorher || document.activeElement?.matches?.('input, select')) return;
  const y = window.scrollY;
  zeichne();
  window.scrollTo(0, y);
}

main.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-naechster-fakt]')) zeigeFakt();
  const umschalt = ev.target.closest('[data-ansicht]');
  if (umschalt) wechsleAnsicht(umschalt.dataset.ansicht);
});
addEventListener('hashchange', () => { profilZustand.offen = null; profilZustand.alle = false; zeichne({ fokus: true }); });

try {
  await laden();
  zeichne();
  ladeIch().then(() => { if (location.hash.startsWith('#/besucher')) markiereNavi('besucher'); zeigeVerlaufJetzt(); });
  setInterval(nachladen, 60000);
} catch (fehler) {
  main.innerHTML = `<section class="band band-dunkel"><div class="band-innen">
    <p class="fehler">Die Statistik konnte gerade nicht geladen werden (${esc(fehler.message)}). Bitte in ein paar Minuten neu laden.</p></div></section>`;
}
