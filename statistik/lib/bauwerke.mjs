// Bauwerke (Farmen und Gebäude) vom Community-Bot holen und als BlueMap-Marker ausgeben.
// Quelle ist der Bot (/hooks/minecraft/bauwerke); hier wird nur zwischengespeichert. Ohne Einrichtung bleibt alles leer.

export const KARTEN = { oberwelt: 'Oberwelt', nether: 'Nether', ende: 'End' };
const ABSTAND_MS = 60_000;
const BILD_MAX = 9 * 1024 * 1024;
const BILDER_IM_SPEICHER_MAX = 40 * 1024 * 1024;
const BILDTYPEN = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const entschaerft = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]);

export function bauwerkeQuelle({ url, schluessel, hole = (u, init) => fetch(u, { ...init, signal: AbortSignal.timeout(10_000) }), jetzt = () => Date.now() }) {
  let liste = [];
  let zuletzt = -Infinity;
  let laeuft = null;
  const bilder = new Map();
  let groesse = 0;
  const kopf = { Authorization: `Bearer ${schluessel}` };

  async function lade() {
    try {
      const a = await hole(url, { headers: kopf });
      if (!a.ok) throw new Error(`HTTP ${a.status}`);
      const neu = (await a.json()).bauwerke;
      if (!Array.isArray(neu)) throw new Error('unerwartete Antwort');
      liste = neu;
    } catch (e) { console.warn(`Bauwerke nicht abgerufen: ${e.message}`); } // alter Stand bleibt
  }

  async function alle() {
    if (url && jetzt() - zuletzt >= ABSTAND_MS) {
      zuletzt = jetzt();
      laeuft = lade();
    }
    await laeuft;
    return liste;
  }

  // nur Bilder, die in der Liste stehen; Bild-IDs ändern sich beim Ersetzen, deshalb darf der Speicher sie behalten
  async function bild(id) {
    if (!url || !(await alle()).some((b) => b.bilder?.includes(id))) return null;
    if (bilder.has(id)) return bilder.get(id);
    try {
      const a = await hole(`${url}/bild/${id}`, { headers: kopf });
      const typ = a.headers.get('content-type')?.split(';')[0];
      if (!a.ok || !BILDTYPEN.has(typ)) return null;
      const inhalt = Buffer.from(await a.arrayBuffer());
      if (inhalt.length > BILD_MAX) return null;
      while (groesse + inhalt.length > BILDER_IM_SPEICHER_MAX && bilder.size) {
        const [alt, wert] = bilder.entries().next().value;
        groesse -= wert.inhalt.length;
        bilder.delete(alt);
      }
      groesse += inhalt.length;
      bilder.set(id, { typ, inhalt });
      return bilder.get(id);
    } catch { return null; }
  }

  return { alle, bild };
}

// Markerdatei einer BlueMap-Karte. `detail` ist HTML, deshalb wird alles Eingegebene entschärft.
export function marker(liste, dimension) {
  const gruppe = (art, label) => {
    const markers = {};
    for (const b of liste) {
      if (b.dimension !== dimension || b.art !== art) continue;
      markers[`b${b.id}`] = {
        type: 'poi',
        classes: [], // der Betrachter bricht ohne diese Liste beim Anlegen des Markers ab
        anchor: { x: 25, y: 45 }, // Spitze des Standard-Symbols; ohne Anker steht es beim Herauszoomen daneben
        label: String(b.name),
        position: { x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 },
        detail: `<b>${entschaerft(b.name)}</b><br>${entschaerft(b.typ)}${b.rate ? ` · ${entschaerft(b.rate)}` : ''}<br>${entschaerft(b.x)} ${entschaerft(b.y)} ${entschaerft(b.z)}<br>${entschaerft((b.erbauer ?? []).join(', '))}`,
      };
    }
    return { label, toggleable: true, defaultHidden: false, markers };
  };
  return { farmen: gruppe('farm', 'Farmen'), gebaeude: gruppe('gebaeude', 'Gebäude') };
}
