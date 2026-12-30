// Reiter „Achievements“: was fehlt einem Spieler noch bei den Vanilla-Fortschritten?
// Die Rechenlogik (ohne DOM) steht oben und ist getestet; unten das Zeichnen.
// Daten: GET /api/achievements → { aufgaben, spieler: { uuid: { erledigt, teil } }, ich, alle, stand }

const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Für einen Spieler: jede Aufgabe mit Status. teil: { gesamt, da: [Name], fehlt: [Name] } nur bei Aufgaben mit mehreren Teilen.
export function berechne(aufgaben, stand) {
  const erledigt = new Set(stand?.erledigt ?? []);
  return aufgaben.map((a) => {
    const fertig = erledigt.has(a.id);
    let teil = null;
    if (a.teil) {
      const ok = new Set(fertig ? a.teil.map((_, i) => i) : (stand?.teil?.[a.id] ?? []));
      teil = { gesamt: a.teil.length, da: a.teil.filter((_, i) => ok.has(i)), fehlt: a.teil.filter((_, i) => !ok.has(i)) };
    }
    return { ...a, fertig, teil };
  });
}

// filter: { status: 'offen' | 'alle' | 'fertig', suche }. Suche trifft Titel, Beschreibung und Teilnamen (ohne Groß-/Kleinschreibung, ohne Akzente).
export function filtere(zeilen, { status = 'offen', suche = '' } = {}) {
  const q = norm(suche).trim();
  const trifft = (z) => !q || [z.titel, z.beschr, z.kat, ...(z.teil ? [...z.teil.da, ...z.teil.fehlt] : [])].some((t) => norm(t).includes(q));
  return zeilen.filter((z) => (status === 'alle' || (status === 'fertig') === z.fertig) && trifft(z));
}

export const zusammenfassung = (zeilen) => ({ fertig: zeilen.filter((z) => z.fertig).length, gesamt: zeilen.length });

// ---------- Zeichnen ----------

export function zeigeAchievements(wurzel, a, { esc, name, setzeFokus }) {
  const uuids = Object.keys(a.spieler);
  const zustand = { wer: uuids.includes(a.ich) ? a.ich : uuids[0], status: 'offen', suche: '' };
  const hinweis = '<p class="zaehlt ach-hinweis">Die Daten kommen aus den gespeicherten Fortschrittsdateien des Servers und hinken deshalb ein paar Minuten hinterher. Frisch Geschafftes taucht erst auf, wenn der Server gespeichert hat (spätestens nach etwa 5 Minuten).</p>';
  if (!zustand.wer) {
    wurzel.innerHTML = `<section class="band band-dunkel"><div class="band-innen"><h1 class="titel">Achievements</h1>
      <p class="lead">Für dich liegt noch nichts vor. Sobald du auf dem Server ein Achievement geholt hast, steht hier, was dir noch fehlt.</p>${hinweis}</div></section>`;
    return;
  }

  const zeile = (z) => {
    const t = z.teil;
    const fortschritt = t ? `<span class="ach-zahl">${t.da.length} / ${t.gesamt}</span>` : '';
    const liste = t ? `<div class="ach-teile">
        ${t.fehlt.length ? `<p class="ach-ueber">Fehlt noch</p><ul class="ach-fehlt">${t.fehlt.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
        ${t.da.length ? `<details class="ach-da"><summary>Schon geschafft (${t.da.length})</summary><ul>${t.da.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
      </div>` : '';
    return `<article class="ach${z.fertig ? ' ach-fertig' : ''}${t ? ' ach-teilbar' : ''}">
      <header><h3>${z.fertig ? '<span aria-label="geschafft">✓</span> ' : ''}${esc(z.titel)}</h3>${fortschritt}</header>
      <p class="ach-text">${esc(z.beschr)}</p>${liste}</article>`;
  };

  const zeichneListe = () => {
    const alle = berechne(a.aufgaben, a.spieler[zustand.wer]);
    const { fertig, gesamt } = zusammenfassung(alle);
    const gefiltert = filtere(alle, zustand);
    const teilbar = gefiltert.filter((z) => z.teil);
    const einfach = gefiltert.filter((z) => !z.teil);
    const nachKat = new Map();
    for (const z of einfach) nachKat.set(z.kat, [...(nachKat.get(z.kat) ?? []), z]);
    const prozent = Math.round((fertig / gesamt) * 100);
    wurzel.querySelector('[data-ach-kopf]').innerHTML = `<strong>${esc(name(zustand.wer))}</strong>: ${fertig} von ${gesamt} geschafft, ${gesamt - fertig} offen
      <span class="ach-balken" role="img" aria-label="${prozent} Prozent"><span style="width:${prozent}%"></span></span>`;
    wurzel.querySelector('[data-ach-liste]').innerHTML = gefiltert.length
      ? `${teilbar.length ? `<h2 class="ach-titel">Mit Teilfortschritt</h2><div class="ach-raster">${teilbar.map(zeile).join('')}</div>` : ''}
         ${[...nachKat].map(([kat, zs]) => `<h2 class="ach-titel">${esc(kat)}</h2><div class="ach-raster ach-kacheln">${zs.map(zeile).join('')}</div>`).join('')}`
      : `<p class="lead">${zustand.suche ? 'Dazu gibt es nichts. Anderer Suchbegriff?' : zustand.status === 'offen' ? 'Nichts mehr offen. Du bist durch. Gratulation, du Streber.' : 'Hier ist noch nichts.'}</p>`;
  };

  const spielerWahl = uuids.length > 1
    ? `<label>Spieler <select data-ach-wer>${uuids.map((u) => [u, name(u)]).sort((x, y) => x[1].localeCompare(y[1], 'de')).map(([u, n]) => `<option value="${esc(u)}"${u === zustand.wer ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : '';
  wurzel.innerHTML = `<section class="band band-dunkel"><div class="band-innen">
    <h1 class="titel">Achievements</h1>
    <p class="lead">Das Fenster im Spiel sagt dir nur „53/56“. Hier steht, welches Biom, welcher Mob und welches Tier dir noch fehlt.${a.alle ? '' : ' Du siehst deine eigenen Daten.'}</p>
    <p class="ach-kopf" data-ach-kopf></p>
    <div class="sortleiste">${spielerWahl}
      <label>Anzeigen <select data-ach-status><option value="offen">Nur was fehlt</option><option value="alle">Alles</option><option value="fertig">Nur Geschafftes</option></select></label>
      <input class="suche" type="search" placeholder="Suchen, z. B. Pilzinsel oder Creeper" aria-label="Achievements durchsuchen" data-ach-suche></div>
    <div data-ach-liste></div>${hinweis}
  </div></section>`;
  wurzel.querySelector('[data-ach-wer]')?.addEventListener('change', (e) => { zustand.wer = e.target.value; zeichneListe(); });
  wurzel.querySelector('[data-ach-status]').addEventListener('change', (e) => { zustand.status = e.target.value; zeichneListe(); });
  wurzel.querySelector('[data-ach-suche]').addEventListener('input', (e) => { zustand.suche = e.target.value; zeichneListe(); });
  zeichneListe();
  setzeFokus?.();
}
