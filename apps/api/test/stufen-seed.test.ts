import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openDb } from '../src/db/client.ts';

test('the seeded Stufen match the static data the public site still shows', () => {
  // Read as text: the web workspace is not an ES module package for the API's type check.
  const source = readFileSync(
    new URL('../../web/src/app/shared/data/stufen.ts', import.meta.url),
    'utf8',
  );
  const pattern = /\{ slug: '([^']+)', name: '([^']+)', primaryColor: '([^']+)' \}/g;
  const expected = [...source.matchAll(pattern)].map(([, slug, name, color]) => ({
    slug,
    name,
    color,
  }));
  assert.equal(expected.length, 4, 'parsed the four static Stufen');

  const db = openDb(':memory:');
  const rows = db.$client.prepare('select slug, name, color from stufe order by sort_order').all();
  assert.deepEqual(rows, expected);
});

test('every Stufe has a short name for calendar titles', () => {
  const db = openDb(':memory:');
  const rows = db.$client.prepare('select short_name from stufe order by sort_order').all();
  assert.deepEqual(rows, [
    { short_name: 'Biber' },
    { short_name: 'Wölfe' },
    { short_name: 'Pfader' },
    { short_name: 'Pios' },
  ]);
});
