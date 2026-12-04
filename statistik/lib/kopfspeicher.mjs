// Spielerköpfe mit Zwischenspeicher: Skin einmal am Tag von Mojang, sonst der letzte Stand oder ein Pixelgesicht.
import { readFileSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { kopfPngAusSkin, pixelGesicht, holeSkinVonMojang } from './kopf.mjs';

const TAG_MS = 24 * 3600 * 1000;

// → async (uuid) => { png, alter }; alter = Sekunden, die der Aufrufer das Bild behalten darf
export function erzeugeKopfSpeicher({ cache, testmodus = false, holeSkin = holeSkinVonMojang } = {}) {
  const ordner = cache ?? join(tmpdir(), 'mc-statistik-kopf');
  const imFlug = new Map();
  const fehler = new Map(); // uuid → Zeit des letzten Fehlschlags
  return async function kopf(uuid) {
    if (testmodus) return { png: pixelGesicht(uuid), alter: 3600 };
    mkdirSync(ordner, { recursive: true });
    const datei = join(ordner, `${uuid}.png`);
    try {
      if (Date.now() - statSync(datei).mtimeMs < TAG_MS) return { png: readFileSync(datei), alter: 3600 };
    } catch { /* kein Cache */ }
    const ersatz = () => {
      try { return { png: readFileSync(datei), alter: 300 }; } catch { return { png: pixelGesicht(uuid), alter: 300 }; }
    };
    if (Date.now() - (fehler.get(uuid) ?? 0) < 10 * 60_000) return ersatz();
    if (!imFlug.has(uuid)) {
      imFlug.set(uuid, (async () => {
        try {
          const png = kopfPngAusSkin(await holeSkin(uuid));
          writeFileSync(datei, png);
          return { png, alter: 3600 };
        } catch {
          fehler.set(uuid, Date.now());
          return ersatz();
        } finally {
          imFlug.delete(uuid);
        }
      })());
    }
    return imFlug.get(uuid);
  };
}
