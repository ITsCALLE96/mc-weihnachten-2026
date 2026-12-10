// „Große Momente“: Datumstexte und Sätze (ohne DOM, damit testbar)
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

const entschaerft = (t) => t.replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]);

// namen: fertiges HTML je Person
export function satzHtml(satz, namen) {
  const wer = namen.length > 1 ? `${namen.slice(0, -1).join(', ')} und ${namen.at(-1)}` : namen[0];
  return satz.split('{wer}').map(entschaerft).join(wer);
}
