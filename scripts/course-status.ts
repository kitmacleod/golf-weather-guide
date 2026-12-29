// Reads what each club says about its course, and whether its fees page has changed, for the app.
//   node scripts/course-status.ts <output file>     Set DEBUG=1 to print the text of each page.
import { BUILT_IN, publishedPrices } from '../src/courses.ts';
import { isMain, readJson, request, writeJson } from './files.ts';
import type { BuiltInCourse, Notice } from '../src/types.ts';

/** How to find the notice on each club's status page. */
export const NOTICE_READERS: Record<string, (html: string) => string> = {
  Peterculter: (html) =>
    plainText(html.match(/class="[^"]*coursestatus-text[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || '').slice(0, 300),
  'Cruden Bay': (html) => findNotice(plainText(html), /Championship\s*(?:&|and)\s*St\.? Olaf Courses?\s*:?.{0,160}/i),
};

const ENTITIES: Record<string, string> = {
  amp: '&',
  nbsp: ' ',
  pound: '£',
  ndash: '-',
  mdash: '-',
  rsquo: "'",
  lsquo: "'",
  quot: '"',
  lt: '<',
  gt: '>',
};
const BLOCK_BREAK = '¶';

/** The text of a page, with a ¶ where a block ends. */
export function plainText(html: string): string {
  return html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h\d|td|tr)>|<br\s*\/?>/gi, ` ${BLOCK_BREAK} `)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x?)([\da-f]+);/gi, (_, hex: string, code: string) =>
      String.fromCodePoint(parseInt(code, hex ? 16 : 10)),
    )
    .replace(/&([a-z]+);/gi, (entity: string, name: string) => ENTITIES[name.toLowerCase()] ?? entity)
    .replace(/\s+/g, ' ')
    .trim();
}

/** The matching notice, cut at the end of its block, or of the next one when the first is only a heading. */
function findNotice(text: string, pattern: RegExp): string {
  const blocks = (text.match(pattern)?.[0] || '')
    .split(BLOCK_BREAK)
    .map((block) => block.trim())
    .filter(Boolean);
  const isHeading = blocks.length > 0 && blocks[0].length < 45;
  return blocks
    .slice(0, isHeading ? 2 : 1)
    .join(' ')
    .slice(0, 220);
}

/** Whether any price the app holds is missing from the club's fees page. */
export const feesChanged = (text: string, prices: number[]) =>
  prices.some((price) => !new RegExp(`£\\s*${price}(?!\\d)`).test(text));

const getPage = async (url: string) => (await request(url, { 'user-agent': 'golf-weather-guide status check' })).text();

function debug(name: string, page: string, text: string): void {
  if (process.env.DEBUG) console.log(name, page, text.length, '\n', text.slice(0, 6000));
}

/** Updates what is known about one club. Keeps the last notice when its page cannot be read. */
async function checkClub(course: BuiltInCourse, previous: Notice | undefined, now: string): Promise<Notice> {
  const club: Notice = { ...previous };
  if (course.statusPage) {
    try {
      const html = await getPage(course.statusPage);
      debug(course.name, 'STATUS PAGE', plainText(html));
      const notice = NOTICE_READERS[course.name](html);
      if (!notice) throw new Error('No notice found on the page');
      Object.assign(club, { text: notice, checked: now });
      delete club.problem;
    } catch (error) {
      club.problem = (error as Error).message;
    }
  }
  if (course.feesPage) {
    try {
      const text = plainText(await getPage(course.feesPage));
      debug(course.name, 'FEES PAGE', text);
      club.feesChanged = text.includes('£') ? feesChanged(text, publishedPrices(course)) : null;
      club.feesChecked = now;
      delete club.feesProblem;
    } catch (error) {
      club.feesProblem = (error as Error).message;
    }
  }
  return club;
}

if (isMain(import.meta)) {
  const file = process.argv[2] || 'status.json';
  const previous = readJson<{ courses: Record<string, Notice> }>(file, { courses: {} });
  const now = new Date().toISOString();
  const courses: Record<string, Notice> = {};
  for (const course of BUILT_IN) {
    courses[course.name] = await checkClub(course, previous.courses?.[course.name], now);
    console.log(course.name, JSON.stringify(courses[course.name]));
  }
  writeJson(file, { updated: now, courses }, 1);
}
