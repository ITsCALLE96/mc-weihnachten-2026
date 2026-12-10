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
