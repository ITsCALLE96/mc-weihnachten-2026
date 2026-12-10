// „Wer war zuerst?“: Datumstexte und Auswahl (ohne DOM, damit testbar)
const zone = { timeZone: 'Europe/Berlin' };
const tag = new Intl.DateTimeFormat('de-DE', { ...zone, weekday: 'short', day: '2-digit', month: '2-digit' });
const uhr = new Intl.DateTimeFormat('de-DE', { ...zone, hour: '2-digit', minute: '2-digit' });
const kurz = (datum) => `${datum.slice(8, 10)}.${datum.slice(5, 7)}.`;

export function wannText(e) {
  if (e.zeit) {
    const d = new Date(e.zeit);
    return `${tag.format(d)} um ${uhr.format(d)} Uhr`;
  }
  return e.von === e.bis ? `am ${kurz(e.bis)}` : `zwischen ${kurz(e.von)} und ${kurz(e.bis)}`;
}

const wannMs = (e) => Date.parse(e.zeit ?? `${e.bis}T00:00:00+01:00`);

// die zuletzt vergebenen, neueste zuerst
export const neueste = (eintraege, anzahl) => eintraege.filter((e) => e.uuids.length).sort((a, b) => wannMs(b) - wannMs(a)).slice(0, anzahl);
