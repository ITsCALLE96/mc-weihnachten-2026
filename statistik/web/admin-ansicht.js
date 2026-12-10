// Admin-Bereich: Leistung, Sicherungen, Anti-Cheat, Learnings. Die Daten kommen von /api/admin,
// der Server gibt sie nur dem Admin-Konto. Alle Texte per textContent.
import { ausschnitt, kennzahlen, RUCKELT_UNTER } from './admin.js';
import { teamFilter } from './verlauf.js';

const SVG = 'http://www.w3.org/2000/svg';
function el(name, eigenschaften = {}, ...kinder) {
  const e = name.startsWith('svg:') ? document.createElementNS(SVG, name.slice(4)) : document.createElement(name);
  for (const [k, v] of Object.entries(eigenschaften)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

const zahl = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const datum = (t) => `${t.slice(8, 10)}.${t.slice(5, 7)}.`;
const stundeText = (s) => `${datum(s)} ${s.slice(11, 13)} Uhr`;
const zeitText = (iso) => `${datum(iso)} ${iso.slice(11, 16)} Uhr`;

const ZEITRAEUME = [{ tage: 1, titel: '24 Stunden' }, { tage: 3, titel: '3 Tage' }, { tage: 14, titel: '14 Tage' }, { tage: null, titel: 'Alles' }];
const KURVEN = [
  { id: 'spieler', titel: 'Spieler online', farbe: '#4fd6dc', max: (m) => Math.max(5, m), einheit: '' },
  { id: 'tps', titel: 'TPS (20 ist perfekt, schlechteste Minute je Stunde)', farbe: '#3ccf6e', max: () => 20, einheit: ' TPS' },
  { id: 'ram', titel: 'Arbeitsspeicher belegt', farbe: '#6d93ff', max: () => 100, einheit: ' %' },
];

let tageWahl = 3; // bleibt über das minütliche Neuzeichnen stehen
let beobachter = null;
let teamWahl = null; // Kürzel, null = alle

function kurve(k, stunden, neustarts, breite, zeigen) {
  const hoehe = 120;
  const links = 36;
  const oben = 8;
  const unten = 18;
  const innen = breite - links - 6;
  const max = k.max(Math.max(0, ...stunden.map((s) => s[k.id] ?? 0)));
  const x = (i) => links + (stunden.length > 1 ? (i / (stunden.length - 1)) * innen : innen / 2);
  const y = (v) => oben + (1 - v / max) * (hoehe - oben - unten);
  const svg = el('svg:svg', { viewBox: `0 0 ${breite} ${hoehe}`, width: breite, height: hoehe, role: 'img', 'aria-label': k.titel, class: 'a-svg' });
  for (const v of [0, max / 2, max]) {
    svg.append(el('svg:line', { x1: links, x2: breite - 6, y1: y(v), y2: y(v), class: 'a-gitter' }),
      el('svg:text', { x: links - 6, y: y(v) + 4, class: 'a-achse', 'text-anchor': 'end', text: zahl.format(Math.round(v)) }));
  }
  if (k.id === 'tps') svg.append(el('svg:line', { x1: links, x2: breite - 6, y1: y(RUCKELT_UNTER), y2: y(RUCKELT_UNTER), class: 'a-grenze' }));
  const stelle = new Map(stunden.map((s, i) => [s.stunde, i]));
  for (const n of neustarts) {
    const i = stelle.get(n.stunde);
    if (i === undefined) continue;
    svg.append(el('svg:line', { x1: x(i), x2: x(i), y1: oben, y2: hoehe - unten, class: n.update ? 'a-update' : 'a-neustart' }));
  }
  // Linie mit Lücken, wo nichts gemessen wurde
  let pfad = '';
  let offen = false;
  stunden.forEach((s, i) => {
    if (s[k.id] === null) { offen = false; return; }
    pfad += `${offen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(s[k.id]).toFixed(1)}`;
    const allein = stunden[i - 1]?.[k.id] == null && stunden[i + 1]?.[k.id] == null;
    if (allein) pfad += 'h1';
    offen = true;
  });
  svg.append(el('svg:path', { d: pfad, fill: 'none', stroke: k.farbe, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  for (const [i, anker] of [[0, 'start'], [Math.floor((stunden.length - 1) / 2), 'middle'], [stunden.length - 1, 'end']]) {
    svg.append(el('svg:text', { x: x(i), y: hoehe - 4, class: 'a-achse', 'text-anchor': anker, text: stunden.length > 48 ? datum(stunden[i].stunde) : stundeText(stunden[i].stunde) }));
  }
  const zeiger = el('svg:line', { y1: oben, y2: hoehe - unten, class: 'a-zeiger', visibility: 'hidden' });
  svg.append(zeiger);
  const bewege = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * breite;
    zeigen(Math.max(0, Math.min(stunden.length - 1, Math.round(((px - links) / innen) * (stunden.length - 1)))));
  };
  svg.addEventListener('pointermove', bewege);
  svg.addEventListener('pointerdown', bewege);
  return { svg, markiere: (i) => { zeiger.setAttribute('x1', x(i)); zeiger.setAttribute('x2', x(i)); zeiger.setAttribute('visibility', 'visible'); } };
}

function leistungsTeil(daten) {
  const wurzel = el('div', {});
  const knoepfe = el('div', { class: 'a-knoepfe', role: 'group', 'aria-label': 'Zeitraum' });
  const kacheln = el('div', { class: 'a-kacheln' });
  const ablesen = el('p', { class: 'a-ablesen', 'aria-live': 'polite' });
  const flaeche = el('div', {});
  wurzel.append(knoepfe, kacheln, ablesen, flaeche,
    el('p', { class: 'a-klein', text: 'Gestrichelt: Neustart. Gold: Neustart mit neuer Version. Lücke: Server aus oder keine Messung.' }));
  const male = () => {
    const stunden = ausschnitt(daten.leistung, tageWahl);
    knoepfe.replaceChildren(...ZEITRAEUME.map((z) => el('button', {
      type: 'button', class: 'a-knopf', 'aria-pressed': String(z.tage === tageWahl), text: z.titel,
      onclick: () => { tageWahl = z.tage; male(); },
    })));
    if (!stunden.length) { flaeche.replaceChildren(el('p', { text: 'Noch keine Messwerte.' })); return; }
    const k = kennzahlen(stunden);
    const imBild = new Set(stunden.map((s) => s.stunde));
    const kachel = (wert, titel) => el('div', { class: 'a-kachel' }, el('strong', { text: wert === null ? '–' : zahl.format(wert) }), el('span', { text: titel }));
    kacheln.replaceChildren(
      kachel(k.spieler, 'Spieler gleichzeitig (max.)'),
      kachel(k.tps, 'schlechteste TPS'),
      kachel(k.ruckelStunden, `Stunden mit unter ${RUCKELT_UNTER} TPS`),
      kachel(k.ram, '% Speicher (max.)'),
      kachel(daten.neustarts.filter((n) => imBild.has(n.stunde)).length, 'Neustarts'));
    const breite = Math.max(280, flaeche.clientWidth || 800);
    const kurven = [];
    const zeigen = (i) => {
      const s = stunden[i];
      const starts = daten.neustarts.filter((n) => n.stunde === s.stunde);
      const w = (v, e) => (v === null ? '–' : `${zahl.format(v)}${e}`);
      ablesen.textContent = `${stundeText(s.stunde)}: ${w(s.spieler, '')} Spieler · ${w(s.tps, ' TPS')} · ${w(s.mspt, ' ms je Tick')} · ${w(s.ram, ' % Speicher')}`
        + (starts.length ? ` · ${starts.length > 1 ? `${starts.length} Neustarts` : 'Neustart'}${starts.some((n) => n.update) ? ` (neu: ${starts.map((n) => n.update).filter(Boolean).join(', ')})` : ''}` : '');
      for (const c of kurven) c.markiere(i);
    };
    flaeche.replaceChildren(...KURVEN.map((def) => {
      const c = kurve(def, stunden, daten.neustarts, breite, zeigen);
      kurven.push(c);
      return el('figure', { class: 'a-kurve' }, el('figcaption', { text: def.titel }), c.svg);
    }));
    ablesen.textContent = 'In eine Kurve tippen oder zeigen für die genauen Werte.';
  };
  let alteBreite = 0;
  beobachter?.disconnect();
  beobachter = new ResizeObserver(() => {
    if (flaeche.clientWidth && Math.abs(flaeche.clientWidth - alteBreite) > 8) { alteBreite = flaeche.clientWidth; male(); }
  });
  beobachter.observe(flaeche);
  male();
  return wurzel;
}

function sicherungsTeil(s) {
  if (!s) return el('p', { text: 'Keine Angaben zu den Sicherungen.' });
  const alt = (Date.now() - Date.parse(s.letzte)) / 3600000;
  const w = s.wiederherstellung;
  return el('ul', { class: 'a-liste' },
    el('li', {}, el('strong', { text: alt > 3 ? '⚠ Welt-Sicherung überfällig: ' : '✓ Welt-Sicherung läuft: ' }), `zuletzt ${zeitText(s.letzte)}`),
    el('li', { text: `${s.in24h} Sicherungen in den letzten 24 Stunden, ${s.anzahl} Stände zurück bis ${datum(s.aelteste)}` }),
    w ? el('li', { text: `Letzter Probe-Rückspieler ${zeitText(w.zeit)}: ${w.ok ? 'hat geklappt' : 'FEHLGESCHLAGEN'} (${w.text})` }) : null,
    el('li', { class: 'a-klein', text: 'Die nächtlichen Komplettsicherungen in Proxmox fehlen hier: Dafür bräuchte der Minecraft-Server einen eigenen Zugang zu Proxmox. Fehlschläge kommen von dort per Mail.' }));
}

function antiCheatMitFilter(a, teams) {
  const wurzel = el('div', {});
  const male = () => {
    const auswahl = teamFilter(teams, a?.spieler.map((s) => s.name) ?? []);
    const team = auswahl.find((t) => t.kuerzel === teamWahl);
    const knopf = (kuerzel, titel) => el('button', { type: 'button', class: 'a-knopf', 'aria-pressed': String((team?.kuerzel ?? null) === kuerzel), text: titel, onclick: () => { teamWahl = kuerzel; male(); } });
    wurzel.replaceChildren(...[
      auswahl.length ? el('div', { class: 'a-knoepfe a-teams', role: 'group', 'aria-label': 'Team' }, knopf(null, 'Alle'), auswahl.map((t) => knopf(t.kuerzel, t.name))) : null,
      antiCheatTeil(team ? { ...a, spieler: a.spieler.filter((s) => team.ids.includes(s.name)) } : a, !team),
    ].filter(Boolean));
  };
  male();
  return wurzel;
}

function antiCheatTeil(a, mitPruefungen) {
  if (!a) return el('p', { text: 'Die Anti-Cheat-Datenbank ist gerade nicht lesbar.' });
  if (!a.spieler.length) return el('p', { text: 'Keine Meldungen in den letzten 14 Tagen.' });
  const hoechst = Math.max(...a.spieler.flatMap((s) => Object.values(s.jeTag)));
  // eine Farbe, je mehr desto kräftiger; die Zahl steht immer dabei
  const zelle = (v) => el('td', { class: 'a-zahl', style: v ? `background: rgba(238, 147, 88, ${(0.12 + 0.55 * Math.sqrt(v / hoechst)).toFixed(2)})` : null, text: v ? zahl.format(v) : '·' });
  const kopf = (titel) => el('thead', {}, el('tr', {}, titel.map((t) => el('th', { scope: 'col', text: t }))));
  return el('div', {},
    el('div', { class: 'tabelle-huelle' }, el('table', { class: 'a-tabelle' },
      kopf(['Spieler', ...a.tage.map(datum), 'Summe', 'Meistens']),
      el('tbody', {}, a.spieler.map((s) => el('tr', {}, el('th', { scope: 'row', text: s.name }), a.tage.map((t) => zelle(s.jeTag[t] ?? 0)),
        el('td', { class: 'a-zahl', text: zahl.format(s.gesamt) }),
        el('td', { text: s.pruefungen.slice(0, 2).map(([n, z]) => `${n} (${zahl.format(z)})`).join(', ') })))))),
    // die Zahlen je Prüfung gelten für alle Spieler, deshalb nur ohne Team-Filter
    mitPruefungen && el('div', {},
    el('h3', { text: 'Welche Prüfung schlägt an' }),
    el('p', { class: 'a-klein', text: 'Schlägt eine Prüfung bei fast allen an, ist es eher ein Fehlalarm als lauter Schummler.' }),
    el('div', { class: 'tabelle-huelle' }, el('table', { class: 'a-tabelle a-schmal' },
      kopf(['Prüfung', 'Meldungen', 'bei wie vielen Spielern']),
      el('tbody', {}, a.pruefungen.map((p) => el('tr', {}, el('th', { scope: 'row', text: p.name }),
        el('td', { class: 'a-zahl', text: zahl.format(p.anzahl) }), el('td', { class: 'a-zahl', text: `${p.spieler} von ${a.spieler.length}` }))))))));
}

function learningsTeil(l) {
  return el('ol', { class: 'a-zeitleiste' }, l.map((e) => el('li', {},
    el('p', { class: 'a-datum', text: `${datum(e.datum)}${e.datum.slice(0, 4)}` }),
    el('h3', { text: e.titel }),
    el('dl', {}, [['Was', e.was], ['Ursache', e.ursache], ['Lösung', e.loesung]].filter(([, v]) => v)
      .flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])))));
}

export function zeigeAdmin(main, daten, teams) {
  const abschnitt = (titel, inhalt) => el('section', { class: 'a-abschnitt' }, el('h2', { text: titel }), inhalt);
  main.replaceChildren(el('section', { class: 'band band-dunkel' }, el('div', { class: 'band-innen admin' },
    el('div', { class: 'titel-zeile' }, el('h1', { class: 'titel', text: 'Admin' }), el('p', { text: `Nur für dich sichtbar. Stand ${zeitText(daten.stand)}.` })),
  )));
  const innen = main.querySelector('.admin');
  // erst einhängen, dann zeichnen: die Kurven richten sich nach der echten Breite
  innen.append(
    abschnitt('Server-Leistung', leistungsTeil(daten)),
    abschnitt('Sicherungen', sicherungsTeil(daten.sicherungen)),
    abschnitt('Anti-Cheat, letzte 14 Tage', antiCheatMitFilter(daten.antiCheat, teams)),
    abschnitt('Learnings und Vorfälle', learningsTeil(daten.learnings)),
    abschnitt('Griefing-Radar', el('p', { text: 'Kommt später, sobald das Prism-Paket eingespielt ist.' })),
  );
}
