import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('Spielertexte nennen keinen Vornamen, sondern den Server-Admin', () => {
  const seite = readFileSync(join(import.meta.dirname, 'web', 'index.html'), 'utf8');
  assert.ok(!seite.includes('Pascal'));
  assert.match(seite, /Für den Server-Admin wird 30 Tage lang gezählt/);
  assert.match(seite, /Fragen an den Server-Admin\./);
});

test('Datenschutz-Text nennt die Teams und was ein Ausblenden dort bewirkt', () => {
  const seite = readFileSync(join(import.meta.dirname, 'web', 'index.html'), 'utf8');
  assert.match(seite, /in welchem Clan\/Team du bist/);
  assert.match(seite, /nur noch als „\+1 Mitglied“/);
});

test('Datenschutz-Text nennt die Anti-Cheat-Übersicht für den Admin', () => {
  const seite = readFileSync(join(import.meta.dirname, 'web', 'index.html'), 'utf8');
  assert.match(seite, /Anti-Cheat-Software wann angeschlagen hat/);
});
