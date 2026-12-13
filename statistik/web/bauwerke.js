// Seite „Bauwerke“: Farmen und Gebäude der Mitspieler (ohne DOM, damit testbar). Alles Eingegebene wird entschärft.
import { sucheHtml } from './wo.js';

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]);
export const DIMENSION = { oberwelt: 'Oberwelt', nether: 'Nether', ende: 'End' };
export const NUTZUNG = { frei: 'Bedient euch', fragen: 'Fragt vorher', privat: 'Finger weg' };

// Adresse in der BlueMap-Ansicht: #karte:x:y:z:abstand:drehung:neigung:kippen:ortho:modus
export const kartenLink = (b) => `/karte/#${b.dimension}:${b.x}:${b.y}:${b.z}:150:0:0.9:0:0:perspective`;

// Zeile im Freigabe-Format von Xaeros Karte (wie im Discord-Beitrag)
const SATZ = { oberwelt: 'overworld', nether: 'the-nether', ende: 'the-end' };
export function wegpunkt(b) {
  const name = String(b.name ?? '').replace(/[:`]/g, ' ').split(/\s+/).filter(Boolean).join(' ').slice(0, 32) || 'Bauwerk';
  return `xaero-waypoint:${name}:${name[0].toUpperCase()}:${Number(b.x)}:${Number(b.y)}:${Number(b.z)}:6:false:0:Internal-${SATZ[b.dimension]}-waypoints`;
}

const quelle = (url) => (/^https:\/\/www\.youtube\.com\/watch\?v=/.test(url ?? '') ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Video zum Nachbauen</a>` : '');

export function rateText(b) {
  if (b.art !== 'farm') return '';
  if (!b.rate) return 'Rate wird gemessen';
  return b.rate_gemessen ? `${b.rate} (vom Server gemessen)` : b.rate;
}

export function karteHtml(b, mitKarte) {
  const zeile = (name, wert) => (wert ? `<dt>${name}</dt><dd>${wert}</dd>` : '');
  return `<li class="bauwerk" data-art="${esc(b.art)}">
  <h3>${esc(b.name)}</h3><p class="bauwerk-typ">${esc(b.typ)}${rateText(b) ? ` · ${esc(rateText(b))}` : ''}</p>
  ${b.bilder.map((id) => `<a href="/api/bauwerke/bild/${Number(id)}" target="_blank"><img src="/api/bauwerke/bild/${Number(id)}" alt="Screenshot: ${esc(b.name)}" loading="lazy" decoding="async"></a>`).join('')}
  <p>${esc(b.beschreibung)}</p>
  <dl>${zeile('Wo', `${Number(b.x)} ${Number(b.y)} ${Number(b.z)} · ${esc(DIMENSION[b.dimension])}`)}${zeile('Was tun?', esc(b.anleitung))}${zeile('Dürfen andere ran?', esc(NUTZUNG[b.nutzung]))}${zeile('Material', esc(b.material))}${zeile('Von', esc(b.erbauer.join(', ')))}${zeile('Herkunft', b.herkunft === 'nachgebaut' ? quelle(b.quelle) : 'Selbst gebaut')}</dl>
  <details><summary>Wegpunkt für Xaero</summary><p>Kopieren, im Spiel in den Chat einfügen, „Add“ klicken.</p><code class="wegpunkt">${esc(wegpunkt(b))}</code></details>
  <p class="bauwerk-links">${mitKarte ? `<a class="knopf hell" href="${esc(kartenLink(b))}">Auf der Karte zeigen</a>` : ''}<a href="${esc(b.discord)}" target="_blank" rel="noopener noreferrer">Im Discord fragen</a></p>
</li>`;
}

export function seiteHtml({ bauwerke, karte }, art = 'alle') {
  const liste = bauwerke.filter((b) => art === 'alle' || b.art === art);
  const chip = (wert, text) => `<a class="chip${art === wert ? ' an' : ''}" href="#/bauwerke${wert === 'alle' ? '' : `/${wert}`}">${text}</a>`;
  return `<section class="band band-dunkel"><div class="band-innen">
  <h1 class="titel">Bauwerke</h1>
  <p class="lead">Farmen, die angeblich laufen, und Häuser, die angeblich stehen. Selber eintragen: im Discord unter „bauwerke“.</p>
  <p class="bauwerk-chips">${chip('alle', 'Alles')}${chip('farm', 'Farmen')}${chip('gebaeude', 'Gebäude')}${chip('wo', 'Wo krieg ich …?')}${karte ? '<a class="chip" href="/karte/">Zur Karte</a>' : ''}</p>
  ${art === 'wo' ? sucheHtml() : liste.length ? `<ul class="bauwerke">${liste.map((b) => karteHtml(b, karte)).join('')}</ul>` : '<p class="leer">Noch nichts da. Entweder baut keiner was, oder alle sind zu schüchtern.</p>'}
  </div></section>`;
}
