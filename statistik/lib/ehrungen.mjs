// Honorable Mentions: rechnen sich aus den Werten der sichtbaren Spieler selbst aus.
// Eingabe enthält nie ausgeblendete Spieler. Ton: frech, aber lieb.
import { WERT, BESTENLISTEN } from './titel.mjs';
import { anzahl, nachEinheit } from './format.mjs';

const MAX_EINZELSTUECKE = 3;
// Kategorien, in denen „nur du“ etwas erzählt (Reihenfolge = Vorrang)
const EINZEL_KATEGORIEN = ['killed', 'killed_by', 'custom', 'crafted', 'mined', 'used'];
const EINZEL_TEXT = {
  killed: (n) => `Als einzige Person auf dem Server besiegt: ${n}.`,
  killed_by: (n) => `Als einzige Person auf dem Server erwischt worden von: ${n}.`,
  custom: (n) => `Als einzige Person auf dem Server mit diesem Eintrag: „${n}“.`,
  crafted: (n) => `Als einzige Person auf dem Server hergestellt: ${n}.`,
  mined: (n) => `Als einzige Person auf dem Server abgebaut: ${n}.`,
  used: (n) => `Als einzige Person auf dem Server benutzt: ${n}.`,
};

// Zuwachs der letzten Woche
const HELD = [
  { wert: 'spielzeit', einheit: 'zeit', text: (z) => `Diese Woche ${z} gespielt. Draußen soll es auch schön sein.` },
  { wert: 'abgebaut', einheit: 'anzahl', text: (z) => `Diese Woche ${z} Blöcke mehr abgebaut. Die Spitzhacke bittet um Urlaub.` },
  { wert: 'mobs', einheit: 'anzahl', text: (z) => `Diese Woche ${z} Monster mehr erledigt. Die Nacht ist beleidigt.` },
  { wert: 'strecke', einheit: 'strecke', text: (z) => `Diese Woche ${z} mehr unterwegs. Sitzfleisch: keins.` },
];

function einzelstuecke(spieler, namen) {
  if (spieler.length < 3) return [];
  const wer = new Map(); // schluessel → [uuid]
  for (const s of spieler) {
    for (const [k, v] of Object.entries(s.werte)) {
      if (!(v > 0) || !EINZEL_KATEGORIEN.includes(k.split(':')[0]) || /_one_cm$|time/.test(k)) continue;
      if (!wer.has(k)) wer.set(k, []);
      wer.get(k).push(s.uuid);
    }
  }
  const rang = (k) => EINZEL_KATEGORIEN.indexOf(k.split(':')[0]);
  const aus = [];
  const je = new Map();
  for (const k of [...wer.keys()].filter((k) => wer.get(k).length === 1).sort((a, b) => rang(a) - rang(b) || a.localeCompare(b))) {
    const [uuid] = wer.get(k);
    if ((je.get(uuid) ?? 0) >= MAX_EINZELSTUECKE) continue;
    je.set(uuid, (je.get(uuid) ?? 0) + 1);
    aus.push({ id: 'einzelstueck', titel: 'Einzelstück', uuid, stat: k, text: EINZEL_TEXT[k.split(':')[0]](namen[k] ?? k) });
  }
  return aus;
}

function fotofinish(spieler, rang, nameVon) {
  let best = null;
  for (const d of BESTENLISTEN) {
    const [a, b] = rang[d.wert] ?? [];
    if (!b || a.wert < 10) continue;
    const abstand = (a.wert - b.wert) / a.wert;
    if (!best || abstand < best.abstand) best = { d, a, b, abstand };
  }
  if (!best) return [];
  const { d, a, b } = best;
  const vorsprung = a.wert - b.wert;
  const text = vorsprung === 0
    ? `${nameVon(a.uuid)} und ${nameVon(b.uuid)} stehen bei „${d.titel}“ exakt gleichauf. Das schreit nach Verlängerung.`
    : `${nameVon(a.uuid)} liegt bei „${d.titel}“ ganze ${nachEinheit(d.einheit, vorsprung)} vor ${nameVon(b.uuid)}. Nicht nachlassen.`;
  return [{ id: 'fotofinish', titel: 'Fotofinish', uuid: a.uuid, gegen: b.uuid, liste: d.id, text }];
}

function meiste(spieler, rang, plaetze) {
  const zahl = new Map();
  for (const d of BESTENLISTEN) {
    for (const r of (rang[d.wert] ?? []).slice(0, plaetze.bis).slice(plaetze.von - 1)) zahl.set(r.uuid, (zahl.get(r.uuid) ?? 0) + 1);
  }
  let best = null;
  for (const s of spieler) {
    const n = zahl.get(s.uuid) ?? 0;
    if (n > (best?.n ?? 0)) best = { uuid: s.uuid, n };
  }
  return best;
}

function helden(spieler, vorher) {
  if (!vorher) return [];
  const aus = [];
  const alt = (uuid, wert) => WERT[wert](vorher.statistiken.get(uuid) ?? {}, { istBlock: () => false }) || 0;
  // ohne Stand von damals zählt eine Person nicht (neu dabei oder früher ausgeblendet)
  const dabei = spieler.filter((s) => vorher.statistiken.has(s.uuid));
  for (const h of HELD) {
    let best = null;
    for (const s of dabei) {
      const plus = s.w[h.wert] - alt(s.uuid, h.wert);
      if (plus > (best?.plus ?? 0)) best = { uuid: s.uuid, plus };
    }
    if (best) aus.push({ id: 'held', titel: 'Held der Woche', uuid: best.uuid, wert: h.wert, text: h.text(nachEinheit(h.einheit, best.plus)) });
  }
  return aus;
}

// spieler: [{ uuid, name, werte, w }], rang: wertName → [{ uuid, wert }] absteigend, namen: schluessel → Anzeigename
export function baueEhrungen({ spieler, rang, namen, vorher = null }) {
  const nameVon = (u) => spieler.find((s) => s.uuid === u)?.name ?? '';
  const aus = [...helden(spieler, vorher), ...fotofinish(spieler, rang, nameVon)];
  if (spieler.length >= 2) {
    const silber = meiste(spieler, rang, { von: 2, bis: 2 });
    if (silber?.n >= 2) aus.push({ id: 'silber', titel: 'Dauer-Silber', uuid: silber.uuid, text: `${anzahl(silber.n)}-mal Zweiter. Gold ist auch nur gelbes Silber.` });
  }
  if (spieler.length >= 3) {
    const alles = meiste(spieler, rang, { von: 1, bis: 3 });
    if (alles?.n >= 3) aus.push({ id: 'allrounder', titel: 'Allrounder', uuid: alles.uuid, text: `${anzahl(alles.n)}-mal unter den ersten drei. Kann alles. Außer Pause machen.` });
  }
  return [...aus, ...einzelstuecke(spieler, namen)];
}
