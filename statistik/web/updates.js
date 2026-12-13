// Seite „Updates“ (ohne DOM, damit testbar). Die Einträge liefert /api/updates.
import { esc } from './bauwerke.js';

const datum = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;

export function seiteHtml(tage) {
  const punkt = (p) => `<li><h3>${esc(p.titel)}${p.vorschau ? ' <small>Vorschau, nur für dich</small>' : ''}</h3><p>${esc(p.text)}</p></li>`;
  return `<section class="band band-dunkel"><div class="band-innen">
  <h1 class="titel">Updates</h1>
  <p class="lead">Was sich geändert hat, damit keiner behaupten kann, das hätte ihm niemand gesagt.</p>
  ${tage.length ? tage.map((t) => `<h2 class="updates-tag"><time datetime="${esc(t.datum)}">${datum(t.datum)}</time></h2><ul class="updates">${t.punkte.map(punkt).join('')}</ul>`).join('') : '<p class="leer">Gerade nichts zu berichten.</p>'}
  </div></section>`;
}
