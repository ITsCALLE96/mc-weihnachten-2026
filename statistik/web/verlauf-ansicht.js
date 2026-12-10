// Verlauf auf der Startseite: großer Graph, Ereignisse darunter, Filter darüber. Rechnen: verlauf.js.
import { waehle, bereich, stuecke, stufen, farben, GRAU, filtereEreignisse, teamFilter, istTeam } from './verlauf.js';

const ARTEN = [
  { id: 'erster', titel: 'Erste Male', form: 'stern' },
  { id: 'erfolg', titel: 'Erfolge', form: 'raute' },
  { id: 'spende', titel: 'Spenden', form: 'kreis' },
];
const SPUR_FARBE = { erster: '#f6c744', erfolg: '#b8c0e6', spende: '#4fd6dc' };
// Rohwert → Zahl an der Achse
const TEILER = { zeit: 72000, strecke: 100000 };
const ACHSENTEXT = { zeit: 'Stunden', strecke: 'Kilometer' };

// bleibt über das minütliche Neuzeichnen hinweg stehen; null = alles an
const wahl = { gross: 'spielzeit', werte: null, spieler: null, arten: null, von: null, bis: null, tag: null, tabelle: false, filterOffen: null };
let beobachter = null;

const zahl = new Intl.NumberFormat('de-DE');
const tagFormat = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const tagLang = (t) => tagFormat.format(new Date(`${t}T12:00:00Z`));
const tagKurz = (t) => `${t.slice(8, 10)}.${t.slice(5, 7)}.`;

const SVG = 'http://www.w3.org/2000/svg';
function el(name, eigenschaften = {}, ...kinder) {
  const e = name.startsWith('svg:') ? document.createElementNS(SVG, name.slice(4)) : document.createElement(name);
  for (const [k, v] of Object.entries(eigenschaften)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter(Boolean));
  return e;
}

function marke(form, x, y, farbe) {
  const gemeinsam = { fill: farbe, stroke: '#0f1330', 'stroke-width': 2 };
  if (form === 'kreis') return el('svg:circle', { cx: x, cy: y, r: 5.5, ...gemeinsam });
  if (form === 'raute') return el('svg:path', { d: `M${x} ${y - 7}L${x + 7} ${y}L${x} ${y + 7}L${x - 7} ${y}Z`, ...gemeinsam });
  const punkte = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 4 : 9;
    const w = (Math.PI / 5) * i - Math.PI / 2;
    return `${x + r * Math.cos(w)},${y + r * Math.sin(w)}`;
  });
  return el('svg:polygon', { points: punkte.join(' '), ...gemeinsam });
}

// wurzel: leerer Abschnitt; hilfen: { verlauf, name(uuid), fmtWert(einheit, roh), ich }
export function zeigeVerlauf(wurzel, { verlauf, teams, name, fmtWert: fmtAllgemein, ich }) {
  // Spielzeit in Stunden wie an der Achse, nicht in „3 Tage 10 Std.“
  const fmtWert = (einheit, v) => (einheit === 'zeit' ? `${zahl.format(Math.round(v / TEILER.zeit))} Std.` : fmtAllgemein(einheit, v));
  // auf dem Handy sind die Filter zugeklappt, sonst käme der Graph erst nach zwei Bildschirmen
  wahl.filterOffen ??= matchMedia('(min-width: 641px)').matches;
  const { tage, werte, spieler } = verlauf;
  // Reihenfolge für Farben: wer zuerst da war, dann nach Kennung – ändert sich nicht, wenn jemand überholt
  const dabeiSeit = (u) => spieler[u].spielzeit.findIndex((v) => v !== null);
  const uuids = Object.keys(spieler).sort((a, b) => dabeiSeit(a) - dabeiSeit(b) || a.localeCompare(b));
  if (wahl.spieler) wahl.spieler = wahl.spieler.filter((u) => spieler[u]);
  if (wahl.spieler?.length === 0) wahl.spieler = null;

  const innen = el('div', { class: 'band-innen' });
  wurzel.replaceChildren(innen);

  const neu = () => {
    const aktiv = document.activeElement?.dataset?.merke;
    zeichneAlles();
    if (aktiv) innen.querySelector(`[data-merke="${CSS.escape(aktiv)}"]`)?.focus({ preventScroll: true });
  };

  function zeichneAlles() {
    const [i0, i1] = bereich(tage, wahl.von, wahl.bis);
    const gezeigt = wahl.spieler ?? uuids;
    const farbe = farben(uuids, wahl.spieler);
    const sichtbareWerte = werte.filter((w) => !wahl.werte || wahl.werte.includes(w.id));
    const gross = sichtbareWerte.find((w) => w.id === wahl.gross) ?? sichtbareWerte[0];
    const ereignisse = filtereEreignisse(verlauf.ereignisse, { spieler: wahl.spieler, arten: wahl.arten, von: tage[i0], bis: tage[i1] });

    const chip = (merke, text, an, klick, punkt) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(an), 'data-merke': merke, onclick: () => { klick(); neu(); } },
      punkt && el('i', { class: 'v-punkt', style: `background:${punkt}` }), el('span', { text }));
    const reihe = (titel, ...inhalt) => el('div', { class: 'v-filter', role: 'group', 'aria-label': titel }, el('b', { text: titel }), ...inhalt);

    const tagWahl = (merke, titel, wert, setze) => el('label', {}, `${titel} `, el('select', { 'data-merke': merke, onchange: (ev) => { setze(ev.target.value); ev.target.blur(); neu(); } },
      tage.map((t) => el('option', { value: t, text: tagLang(t), selected: t === wert }))));
    const letzte7 = tage[Math.max(0, tage.length - 7)];

    const gefiltert = wahl.spieler || wahl.werte || wahl.arten || wahl.von || wahl.bis;
    const leiste = el('div', { class: 'v-filterleiste' },
      teamFilter(teams, uuids).length > 0 && reihe('Team',
        teamFilter(teams, uuids).map((t) => chip(`t-${t.kuerzel}`, t.name, istTeam(wahl.spieler, t.ids), () => { wahl.spieler = istTeam(wahl.spieler, t.ids) ? null : t.ids; }))),
      reihe('Wer',
        chip('s-alle', 'Alle', !wahl.spieler, () => { wahl.spieler = null; }),
        uuids.map((u) => chip(`s-${u}`, u === ich ? `${name(u)} (ich)` : name(u), Boolean(wahl.spieler?.includes(u)), () => { wahl.spieler = waehle(wahl.spieler, u, uuids); }, farbe.get(u)))),
      reihe('Werte',
        chip('w-alle', 'Alle', !wahl.werte, () => { wahl.werte = null; }),
        werte.map((w) => chip(`w-${w.id}`, w.titel, Boolean(wahl.werte?.includes(w.id)), () => { wahl.werte = waehle(wahl.werte, w.id, werte.map((x) => x.id)); }))),
      reihe('Ereignisse',
        chip('a-alle', 'Alle', !wahl.arten, () => { wahl.arten = null; }),
        ARTEN.map((a) => chip(`a-${a.id}`, a.titel, Boolean(wahl.arten?.includes(a.id)), () => { wahl.arten = waehle(wahl.arten, a.id, ARTEN.map((x) => x.id)); }, SPUR_FARBE[a.id]))),
      reihe('Zeitraum',
        chip('z-alle', 'Seit Eröffnung', !wahl.von && !wahl.bis, () => { wahl.von = null; wahl.bis = null; }),
        tage.length > 7 && chip('z-7', 'Letzte 7 Tage', wahl.von === letzte7 && !wahl.bis, () => { wahl.von = letzte7; wahl.bis = null; }),
        tagWahl('z-von', 'von', tage[i0], (v) => { wahl.von = v; wahl.bis ??= tage[i1]; }),
        tagWahl('z-bis', 'bis', tage[i1], (v) => { wahl.bis = v; wahl.von ??= tage[i0]; })),
    );
    const filter = el('details', { class: 'v-klappe', open: wahl.filterOffen, ontoggle: (ev) => { wahl.filterOffen = ev.target.open; } },
      el('summary', { 'data-merke': 'klappe', text: `Filter: wer, was, wann${gefiltert ? ' (aktiv)' : ''}` }),
      leiste);

    const flaeche = el('div', { class: 'v-flaeche' });
    const kasten = el('div', { class: 'v-tipp', hidden: true });
    flaeche.append(kasten);
    const tagDetails = el('div', { class: 'v-tag', 'aria-live': 'polite' });

    const legende = el('ul', { class: 'v-legende' }, gezeigt.map((u) => el('li', {}, el('i', { class: 'v-punkt', style: `background:${farbe.get(u)}` }), el('span', { text: name(u) }))));

    const kacheln = el('div', { class: 'v-kacheln' }, sichtbareWerte.map((w) => {
      const an = w.id === gross.id;
      const knopf = el('button', { type: 'button', class: 'v-kachel', 'aria-pressed': String(an), 'data-merke': `k-${w.id}`, onclick: () => { wahl.gross = w.id; neu(); } },
        el('span', { text: w.titel }));
      knopf.append(mini(w, gezeigt, farbe, i0, i1));
      return knopf;
    }));

    const tabelle = el('details', { class: 'v-tabelle', open: wahl.tabelle, ontoggle: (ev) => { wahl.tabelle = ev.target.open; } },
      el('summary', { 'data-merke': 'tabelle', text: `${gross.titel} als Tabelle` }),
      el('div', { class: 'tabelle-huelle' }, el('table', {},
        el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: 'Tag' }), gezeigt.map((u) => el('th', { scope: 'col', class: 'zahl', text: name(u) })))),
        el('tbody', {}, tage.slice(i0, i1 + 1).map((t, k) => el('tr', {}, el('th', { scope: 'row', text: tagLang(t) }),
          gezeigt.map((u) => { const v = spieler[u][gross.id][i0 + k]; return el('td', { class: 'zahl', text: v === null ? '–' : fmtWert(gross.einheit, v) }); })))))));

    innen.replaceChildren(
      el('div', { class: 'titel-zeile' },
        el('h2', { class: 'titel', text: 'Wie alles passiert ist' }),
        el('p', { text: 'Tag für Tag seit der Eröffnung. Namen anklicken zum Vergleichen, auf den Graph tippen für den ganzen Tag.' })),
      verlauf.vorschau ? el('p', { class: 'v-vorschau', text: 'Vorschau: Diesen Bereich siehst bisher nur du.' }) : '',
      filter,
      el('h3', { class: 'v-gross-titel', text: `${gross.titel}${ACHSENTEXT[gross.einheit] ? ` in ${ACHSENTEXT[gross.einheit]}` : ''}, insgesamt am Ende des Tages` }),
      legende,
      flaeche,
      tagDetails,
      el('p', { class: 'v-hinweis', text: 'Wo eine Linie unterbrochen ist, gibt es für den Tag keine Zahlen. Geraten wird nichts.' }),
      kacheln,
      tabelle,
    );

    const zeichneTag = () => {
      const t = wahl.tag;
      if (!t || t < tage[i0] || t > tage[i1]) { tagDetails.replaceChildren(); return; }
      const dort = ereignisse.filter((e) => e.tag === t);
      tagDetails.replaceChildren(
        el('div', { class: 'v-tag-kopf' }, el('b', { text: tagLang(t) }), el('button', { type: 'button', class: 'chip', onclick: () => { wahl.tag = null; zeichneTag(); } }, 'Schließen')),
        dort.length
          ? el('ul', {}, ARTEN.flatMap((a) => dort.filter((e) => e.art === a.id).map((e) => el('li', {}, el('i', { class: 'v-punkt', style: `background:${SPUR_FARBE[a.id]}` }), el('span', { text: satz(e) })))))
          : el('p', { text: 'An dem Tag ist nichts Besonderes passiert. Jedenfalls nichts, was zählt.' }));
    };
    zeichneTag();

    const malen = () => grosserGraph(flaeche, kasten, { w: gross, gezeigt, farbe, i0, i1, ereignisse, waehleTag: (t) => { wahl.tag = t; zeichneTag(); } });
    beobachter?.disconnect();
    let breite = 0;
    beobachter = new ResizeObserver(() => { if (flaeche.clientWidth !== breite) { breite = flaeche.clientWidth; malen(); } });
    beobachter.observe(flaeche);
    breite = flaeche.clientWidth;
    malen();
  }

  function satz(e) {
    const namen = e.uuids.map(name);
    const wer = namen.length > 1 ? `${namen.slice(0, -1).join(', ')} und ${namen.at(-1)}` : namen[0];
    if (e.art === 'erster') return e.satz.replaceAll('{wer}', wer);
    if (e.art === 'spende') return `${wer} hat gespendet: ${zahl.format(e.menge)}`;
    const mehr = e.erfolge.length - 4;
    return `${wer}: ${e.erfolge.slice(0, 4).join(', ')}${mehr > 0 ? ` und ${mehr} weitere` : ''}`;
  }

  function mini(w, gezeigt, farbe, i0, i1) {
    const B = 220;
    const H = 64;
    const max = Math.max(0, ...gezeigt.flatMap((u) => spieler[u][w.id].slice(i0, i1 + 1).map((v) => v ?? 0)));
    const x = (i) => (i1 === i0 ? B / 2 : 3 + ((i - i0) / (i1 - i0)) * (B - 6));
    const y = (v) => H - 3 - (max ? v / max : 0) * (H - 6);
    return el('svg:svg', { viewBox: `0 0 ${B} ${H}`, 'aria-hidden': 'true' },
      el('svg:line', { x1: 0, x2: B, y1: H - 1, y2: H - 1, class: 'v-gitter' }),
      gezeigt.flatMap((u) => stuecke(spieler[u][w.id], i0, i1).map((s) => (s.length === 1
        ? el('svg:circle', { cx: x(s[0][0]), cy: y(s[0][1]), r: 2, fill: farbe.get(u) })
        : el('svg:polyline', { points: s.map(([i, v]) => `${x(i)},${y(v)}`).join(' '), fill: 'none', stroke: farbe.get(u), 'stroke-width': 1.5, 'stroke-linejoin': 'round' })))));
  }

  function grosserGraph(flaeche, kasten, { w, gezeigt, farbe, i0, i1, ereignisse, waehleTag }) {
    const B = Math.max(300, flaeche.clientWidth);
    const schmal = B < 640;
    const direkt = !schmal && gezeigt.length <= 4;
    const links = schmal ? 40 : 56;
    const rechts = direkt ? 130 : 14;
    const hoehe = schmal ? 260 : 400;
    const oben = 12;
    const spuren = ARTEN.filter((a) => !wahl.arten || wahl.arten.includes(a.id));
    const spurH = 28;
    const achseY = oben + hoehe;
    const H = achseY + 28 + spuren.length * spurH + 4;
    const teiler = TEILER[w.einheit] ?? 1;
    const wert = (u, i) => { const v = spieler[u][w.id][i]; return v === null ? null : v / teiler; };
    const max = Math.max(0, ...gezeigt.flatMap((u) => Array.from({ length: i1 - i0 + 1 }, (_, k) => wert(u, i0 + k) ?? 0)));
    const marken = stufen(max, teiler === 1);
    const spalte = (B - links - rechts) / (i1 - i0 + 1);
    const x = (i) => links + spalte * (i - i0 + 0.5);
    const y = (v) => achseY - (v / marken.at(-1)) * hoehe;

    const svg = el('svg:svg', { width: B, height: H, viewBox: `0 0 ${B} ${H}`, tabindex: 0, role: 'img', 'aria-label': `${w.titel} je Spieler von ${tagLang(tage[i0])} bis ${tagLang(tage[i1])}. Pfeiltasten wechseln den Tag, Eingabe zeigt ihn.` });
    for (const m of marken) {
      svg.append(el('svg:line', { x1: links, x2: B - rechts, y1: y(m), y2: y(m), class: 'v-gitter' }),
        el('svg:text', { x: links - 8, y: y(m) + 4, 'text-anchor': 'end', class: 'v-achse', text: zahl.format(m) }));
    }
    const jede = Math.max(1, Math.ceil(56 / spalte));
    for (let i = i0; i <= i1; i++) {
      if ((i1 - i) % jede === 0) svg.append(el('svg:text', { x: x(i), y: achseY + 18, 'text-anchor': 'middle', class: 'v-achse', text: tagKurz(tage[i]) }));
    }
    const faden = el('svg:line', { y1: oben, y2: H - 4, class: 'v-faden', visibility: 'hidden' });
    svg.append(faden);

    const enden = [];
    for (const u of [...gezeigt].sort((a, b) => (farbe.get(a) === GRAU ? 0 : 1) - (farbe.get(b) === GRAU ? 0 : 1))) {
      const teile = stuecke(Array.from({ length: tage.length }, (_, i) => wert(u, i)), i0, i1);
      for (const s of teile) {
        if (s.length > 1) svg.append(el('svg:polyline', { points: s.map(([i, v]) => `${x(i)},${y(v)}`).join(' '), fill: 'none', stroke: farbe.get(u), 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
        else svg.append(el('svg:circle', { cx: x(s[0][0]), cy: y(s[0][1]), r: 4, fill: farbe.get(u), stroke: '#0f1330', 'stroke-width': 2 }));
      }
      const letzt = teile.at(-1)?.at(-1);
      if (letzt) {
        svg.append(el('svg:circle', { cx: x(letzt[0]), cy: y(letzt[1]), r: 4, fill: farbe.get(u), stroke: '#0f1330', 'stroke-width': 2 }));
        enden.push({ u, y: y(letzt[1]) });
      }
    }
    if (direkt) {
      // Namen am rechten Rand, untereinander geschoben, damit sie sich nicht überdecken
      enden.sort((a, b) => a.y - b.y);
      enden.forEach((e, i) => { e.ty = Math.max(e.y, i ? enden[i - 1].ty + 17 : oben + 6); });
      for (const e of enden) {
        svg.append(el('svg:circle', { cx: B - rechts + 12, cy: e.ty, r: 4, fill: farbe.get(e.u) }),
          el('svg:text', { x: B - rechts + 21, y: e.ty + 4, class: 'v-name', text: name(e.u).slice(0, 14) }));
      }
    }

    spuren.forEach((a, k) => {
      const mitte = achseY + 28 + k * spurH + spurH / 2;
      svg.append(el('svg:line', { x1: links, x2: B - rechts, y1: mitte, y2: mitte, class: 'v-gitter' }),
        el('svg:text', { x: 0, y: mitte - 9, class: 'v-achse v-spur', text: a.titel }));
      for (let i = i0; i <= i1; i++) {
        const dort = ereignisse.filter((e) => e.art === a.id && e.tag === tage[i]);
        if (!dort.length) continue;
        // eine Person ausgewählt an dem Tag → deren Farbe, sonst die Farbe der Spur
        const wer = new Set(dort.flatMap((e) => e.uuids).filter((u) => gezeigt.includes(u)));
        const f = wahl.spieler && wer.size === 1 ? farbe.get([...wer][0]) : SPUR_FARBE[a.id];
        const m = marke(a.form, x(i), mitte, f);
        svg.append(m);
      }
    });

    let zeiger = i1;
    const zeige = (i, art, py) => {
      zeiger = i;
      faden.setAttribute('x1', x(i));
      faden.setAttribute('x2', x(i));
      faden.setAttribute('visibility', 'visible');
      const zeilen = art
        ? ereignisse.filter((e) => e.art === art && e.tag === tage[i]).map((e) => el('li', { text: satz(e) }))
        : gezeigt.map((u) => ({ u, v: spieler[u][w.id][i] })).filter((z) => z.v !== null).sort((a, b) => b.v - a.v)
          .map(({ u, v }) => el('li', {}, el('i', { class: 'v-punkt', style: `background:${farbe.get(u)}` }), el('span', { text: name(u) }), el('b', { text: fmtWert(w.einheit, v) })));
      const rest = zeilen.length - 8;
      kasten.replaceChildren(el('strong', { text: tagLang(tage[i]) }),
        zeilen.length ? el('ul', {}, zeilen.slice(0, 8), rest > 0 && el('li', { text: `… und ${rest} weitere` })) : el('p', { text: art ? 'Nichts' : 'Keine Zahlen für diesen Tag' }));
      kasten.hidden = false;
      const links2 = x(i) + 14 + kasten.offsetWidth > B ? x(i) - 14 - kasten.offsetWidth : x(i) + 14;
      kasten.style.left = `${Math.max(0, links2)}px`;
      kasten.style.top = `${Math.max(0, Math.min(py ?? oben + 20, H - kasten.offsetHeight))}px`;
    };
    const weg = () => { kasten.hidden = true; faden.setAttribute('visibility', 'hidden'); };
    const stelle = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = (ev.clientX - r.left) * (B / r.width);
      const py = (ev.clientY - r.top) * (H / r.height);
      const i = Math.min(i1, Math.max(i0, i0 + Math.floor((px - links) / spalte)));
      const spur = py > achseY + 28 ? spuren[Math.floor((py - achseY - 28) / spurH)]?.id : null;
      return { i, spur, py };
    };
    svg.addEventListener('pointermove', (ev) => { const s = stelle(ev); zeige(s.i, s.spur, s.py + 12); });
    svg.addEventListener('pointerleave', weg);
    svg.addEventListener('click', (ev) => waehleTag(tage[stelle(ev).i]));
    svg.addEventListener('blur', weg);
    svg.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); zeige(Math.min(i1, Math.max(i0, zeiger + (ev.key === 'ArrowLeft' ? -1 : 1)))); }
      else if (ev.key === 'Enter') waehleTag(tage[zeiger]);
      else if (ev.key === 'Escape') weg();
    });

    flaeche.querySelector('svg')?.remove();
    flaeche.prepend(svg);
    kasten.hidden = true;
  }

  zeichneAlles();
}
