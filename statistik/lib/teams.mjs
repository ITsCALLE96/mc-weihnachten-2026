// Clans/Teams für die Website: gelesen aus dem LuckPerms-Speicher (server/clans-api.md), nur lesend.
// Datenschutz: Ausgeblendete erscheinen nur als Anzahl; ihre Zahlen zählen anonym in die Summe, wenn sie das
// überall tun (zaehltMit). Einladungen und Discord-IDs werden nicht übernommen.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { WERT } from './titel.mjs';
import { normUuid } from './sichtbarkeit.mjs';

const SUMMEN = ['spielzeit', 'mobs', 'abgebaut', 'spenden', 'fortschritte'];

const ohneAnfuehrung = (t) => {
  const s = t.trim();
  if (s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replaceAll("''", "'");
  if (s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1).replace(/\\(.)/g, '$1');
  return s;
};

// Nur das, was LuckPerms hier schreibt: einfache Felder, die Liste „parents“ und „meta“ als „- schlüssel:“ + „value:“
function leseYaml(text) {
  const felder = {};
  const parents = [];
  const meta = new Map();
  let abschnitt = null;
  let schluessel = null;
  for (const zeile of text.split(/\r?\n/)) {
    const oben = /^([\w-]+):\s*(.*)$/.exec(zeile);
    if (oben) { abschnitt = oben[1]; if (oben[2]) felder[oben[1]] = ohneAnfuehrung(oben[2]); continue; }
    const punkt = /^- (.+?):?\s*$/.exec(zeile);
    if (punkt) {
      schluessel = ohneAnfuehrung(punkt[1]);
      if (abschnitt === 'parents') parents.push(schluessel);
      continue;
    }
    const wert = /^\s+value:\s*(.+)$/.exec(zeile);
    if (wert && abschnitt === 'meta' && schluessel) meta.set(schluessel, ohneAnfuehrung(wert[1]));
  }
  return { felder, parents, meta };
}

const dateien = (ordner) => (existsSync(ordner) ? readdirSync(ordner).filter((f) => f.endsWith('.yml')) : []);
const lies = (pfad) => { try { return leseYaml(readFileSync(pfad, 'utf8')); } catch { return null; } };

// null = Speicher nicht da
export function leseClans(ordner) {
  if (!ordner || !existsSync(join(ordner, 'groups'))) return null;
  const clans = new Map();
  for (const f of dateien(join(ordner, 'groups'))) {
    if (!f.startsWith('clan-')) continue;
    const g = lies(join(ordner, 'groups', f));
    if (!g) continue;
    const gruppe = f.slice(0, -4);
    const kuerzel = gruppe.slice(5).toUpperCase();
    clans.set(gruppe, {
      kuerzel,
      name: g.meta.get('clan.name') ?? kuerzel,
      farbe: g.meta.get('clan.farbe') ?? 'gray',
      gegruendet: g.meta.get('clan.gegruendet') ?? null,
      leiter: normUuid(g.meta.get('clan.leiter')) ?? null,
      mods: [...g.meta.keys()].filter((k) => k.startsWith('clan.mod.')).map((k) => normUuid(k.slice(9))).filter(Boolean),
      mitglieder: [],
    });
  }
  for (const f of dateien(join(ordner, 'users'))) {
    const u = lies(join(ordner, 'users', f));
    const uuid = normUuid(f.slice(0, -4));
    const clan = u && uuid && clans.get(u.parents.find((p) => clans.has(p)));
    if (clan) clan.mitglieder.push({ uuid, name: u.felder.name ?? null, seit: u.meta.get('clan.seit') ?? '' });
  }
  for (const c of clans.values()) {
    c.mitglieder = c.mitglieder.sort((a, b) => a.seit.localeCompare(b.seit) || a.uuid.localeCompare(b.uuid)).map(({ uuid, name }) => ({ uuid, name }));
  }
  return [...clans.values()];
}

const istBedrock = (uuid) => uuid.startsWith('00000000-0000-0000-');

// personen: uuid → Kennung der Person (zwei Konten, eine Person); wird nur zum Zusammenfassen benutzt
export function baueTeams({ clans, statistiken, momente, personen, sichtbar, zaehltMit }) {
  return [...clans]
    .sort((a, b) => String(a.gegruendet).localeCompare(String(b.gegruendet)) || a.kuerzel.localeCompare(b.kuerzel))
    .map((c) => {
      const jePerson = new Map();
      for (const m of c.mitglieder) {
        const p = personen.get(m.uuid) ?? m.uuid;
        if (!jePerson.has(p)) jePerson.set(p, []);
        jePerson.get(p).push(m);
      }
      const mitglieder = [];
      const vertreter = new Map(); // Konto → das Konto, unter dem die Person gezeigt wird
      let verborgen = 0;
      for (const konten of jePerson.values()) {
        const offen = konten.filter((m) => sichtbar(m.uuid));
        if (!offen.length) { verborgen++; continue; }
        const zeige = offen.find((m) => !istBedrock(m.uuid)) ?? offen[0];
        mitglieder.push({ uuid: zeige.uuid, name: zeige.name });
        for (const m of konten) vertreter.set(m.uuid, zeige.uuid);
      }
      const konten = c.mitglieder.map((m) => m.uuid).filter(sichtbar);
      const zaehlen = c.mitglieder.map((m) => m.uuid).filter((u) => sichtbar(u) || zaehltMit(u));
      // ohne ein sichtbares Mitglied stünden in der Summe genau die Zahlen der Ausgeblendeten
      const summen = mitglieder.length
        ? Object.fromEntries(SUMMEN.map((id) => [id, zaehlen.reduce((s, u) => s + WERT[id](statistiken.get(u) ?? {}), 0)]))
        : null;
      const mods = [...new Set(c.mods.map((u) => vertreter.get(u)).filter(Boolean))];
      const leiter = vertreter.get(c.leiter) ?? null;
      return {
        kuerzel: c.kuerzel, name: c.name, farbe: c.farbe, gegruendet: c.gegruendet,
        leiter, mods: mods.filter((u) => u !== leiter), mitglieder, verborgen, summen,
        momente: momente.filter((m) => m.uuids.some((u) => konten.includes(u))),
        konten, // für spätere Team-Linien im Verlaufsgraphen: Schlüssel in verlauf.spieler
      };
    });
}
