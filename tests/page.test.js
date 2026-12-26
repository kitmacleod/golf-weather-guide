// Checks that the pages agree with the files they name and with the scoring.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COSTS } from '../src/scoring.js';

const root = new URL('../', import.meta.url);
const readPage = (name) => readFileSync(new URL(name, root), 'utf8');
const matches = (html, pattern) => [...html.matchAll(pattern)].map((match) => match[1]);

test('every module is preloaded', () => {
  const modules = readdirSync(new URL('src/', root), { recursive: true })
    .filter((file) => file.endsWith('.js'))
    .map((file) => `src/${file}`);
  const preloaded = matches(readPage('index.html'), /<link rel="modulepreload" href="([^"]+)">/g);
  assert.deepEqual(preloaded.sort(), modules.sort());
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
  const number = (text) => Number(text.replace('−', '-').match(/-?[\d.]+/)[0]);
  for (const [id, cost] of Object.entries(COSTS)) {
    const [table] = html.match(new RegExp(`<table class="points" id="${id}">[\\s\\S]*?</table>`));
    const rows = matches(table, /<tr>(<th scope="row">.*?)<\/tr>/g);
    assert.ok(rows.length > 4, id);
    for (const row of rows) {
      const value = number(matches(row, /<th scope="row">(.*?)<\/th>/g)[0]);
      const shown = matches(row, /<td>(.*?)<\/td>/g).map(Number);
      const limits = id === 'wind' ? [10, 20, 30] : [undefined];
      assert.deepEqual(
        shown,
        limits.map((limit) => Math.round(cost(value, limit))),
        `${id} at ${value}`,
      );
    }
  }
});
