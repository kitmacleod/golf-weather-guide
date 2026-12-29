import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const readJson = <T>(file: string, fallback: T): T =>
  existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback;
export const writeJson = (file: string, value: unknown, indent?: number) =>
  writeFileSync(file, `${JSON.stringify(value, null, indent)}\n`);

/** Whether a script was started directly, not imported by a test. */
export const isMain = (meta: ImportMeta) => meta.url === pathToFileURL(process.argv[1] || '').href;

/** Fetches a page or an API reply. Errors never include the address, because it can hold a key. */
export async function request(url: string, headers: Record<string, string> = {}): Promise<Response> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}
