// Checks that index.html and the files it names agree.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const matches = (pattern) => [...html.matchAll(pattern)].map((match) => match[1]);

test('every module is preloaded', () => {
  const modules = readdirSync(new URL('src/', root), { recursive: true })
    .filter((file) => file.endsWith('.js'))
    .map((file) => `src/${file}`);
  assert.deepEqual(matches(/<link rel="modulepreload" href="([^"]+)">/g).sort(), modules.sort());
});

test('every file the page names exists', () => {
  const files = matches(/(?:href|src)="(?!https?:)([^"#]+)"/g);
  assert.ok(files.length > 3);
  for (const file of files) assert.ok(existsSync(new URL(file, root)), file);
});
