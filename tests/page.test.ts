// Checks that the pages agree with the files they name and with the scoring.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bundle } from '../scripts/build.ts';
import { COSTS } from '../src/scoring.ts';
import type { MaxWind } from '../src/types.ts';

const root = new URL('../', import.meta.url);
const readPage = (name: string) => readFileSync(new URL(name, root), 'utf8');
const matches = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]);

test('the built app matches the code in src/', async () => {
  const built = readFileSync(new URL('dist/app.js', root), 'utf8');
  assert.ok(built === (await bundle()), 'dist/app.js is out of date: run npm run build');
});

test('every file the pages name exists', () => {
  for (const page of ['index.html', 'methodology.html']) {
    const files = matches(readPage(page), /(?:href|src)="(?!https?:)([^"#]+)/g);
    assert.ok(files.length > 3);
    for (const file of files) assert.ok(existsSync(new URL(file, root)), `${page}: ${file}`);
  }
});

test('the points tables on the methodology page match the scoring', () => {
  const html = readPage('methodology.html');
  const number = (text: string) => Number(text.replace('−', '-').match(/-?[\d.]+/)?.[0]);
  for (const [id, cost] of Object.entries(COSTS)) {
    const table = html.match(new RegExp(`<table class="points" id="${id}">[\\s\\S]*?</table>`))?.[0] ?? '';
    const rows = matches(table, /<tr>(<th scope="row">.*?)<\/tr>/g);
    assert.ok(rows.length > 4, id);
    for (const row of rows) {
      const value = number(matches(row, /<th scope="row">(.*?)<\/th>/g)[0]);
      const shown = matches(row, /<td>(.*?)<\/td>/g).map(Number);
      // Only the cost of wind depends on the golfer's limit.
      const limits: MaxWind[] = id === 'wind' ? [10, 20, 30] : [20];
      assert.deepEqual(
        shown,
        limits.map((limit) => Math.round(cost(value, limit))),
        `${id} at ${value}`,
      );
    }
  }
});
