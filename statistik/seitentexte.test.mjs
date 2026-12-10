import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const lies = (name) => readFileSync(join(import.meta.dirname, 'web', name), 'utf8');

test('Spielertexte nennen keinen Vornamen', () => {
  for (const name of ['index.html', 'datenschutz.html']) assert.ok(!lies(name).includes('Pascal'), name);
});

test('Unter jeder Seite steht nur noch der Link zum Datenschutz, nicht der lange Text', () => {
  const fuss = lies('index.html').split('<footer')[1];
  assert.match(fuss, /<a href="\/datenschutz">Datenschutz<\/a>/);
  assert.ok(!/Besucher|Discord-ID|Zufallszahl/.test(fuss));
  assert.match(fuss, /Kein offizielles Minecraft-Produkt/);
});

test('Datenschutz-Seite nennt alle Punkte', () => {
  const seite = lies('datenschutz.html');
  for (const wort of ['Anmeldung', 'Prism', '90 Tagen', 'Server-Logs', '30 Tage', 'Sicherungen', '/sethome', 'Clans/Teams',
    'Anti-Cheat', 'Chat-Brücke', 'Bestenliste', 'Besuche der Website', 'Wie lange', 'Statistik: ausblenden', '+1 Mitglied',
    'Zufallszahl', '31.12.', 'Löschung oder Auskunft', '#mc-chat', '#mc-bestenliste', '#mc-anmeldung']) {
    assert.ok(seite.includes(wort), wort);
  }
  assert.ok(!/<#\d|&lt;#/.test(seite), 'keine Discord-Kennungen');
});

test('Datenschutz-Seite nennt die Fristen: Anti-Cheat und Besuche 90 Tage, Discord-Kopie des Chats bleibt', () => {
  const seite = lies('datenschutz.html');
  assert.match(seite, /welche Prüfung es war\. Automatisch gelöscht nach <strong>90 Tagen<\/strong>/);
  assert.match(seite, /Für die Serverleitung wird 90 Tage gezählt/);
  assert.match(seite, /Kopie im Discord-Kanal bleibt/);
});
