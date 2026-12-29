// Drives the real page in Chrome with made-up weather. No request leaves this machine.
import assert from 'node:assert/strict';
import { after, before, test, type TestContext } from 'node:test';
import { type Browser, chromium, type Route } from 'playwright-core';
import { serve } from '../../scripts/serve.ts';
import { ensemble, forecast } from '../weather.ts';
import type { Feed } from '../../src/types.ts';

const NOW = new Date('2026-12-26T09:20:00Z');
const DAYS = Array.from({ length: 8 }, (_, i) => `2026-12-${24 + i}`);
const LIMIT_REPLY = { status: 429, json: { error: true, reason: 'Daily API request limit exceeded.' } };
const { hourly } = forecast({}, DAYS);
type Fulfil = NonNullable<Parameters<Route['fulfill']>[0]>;
const MET_OFFICE: Feed = {
  fetched: '2026-12-26T04:07:30Z',
  courses: {
    Peterculter: {
      time: hourly.time,
      temp: hourly.temperature_2m,
      wind: hourly.wind_speed_10m,
      gust: hourly.wind_gusts_10m,
      rain: hourly.precipitation,
    },
  },
};
let browser: Browser;
let site: Awaited<ReturnType<typeof serve>>;

before(async () => {
  site = await serve(0);
  const executablePath = process.env.CHROME_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
});
after(async () => {
  await browser?.close();
  site?.server.close();
});

/** Answers for every outside service, by host. Anything else is refused. */
function answer(url: URL): Fulfil {
  const latitudes = (url.searchParams.get('latitude') || '').split(',');
  const forEachCourse = (make: (latitude: string) => unknown) => ({
    json: latitudes.length > 1 ? latitudes.map(make) : make(latitudes[0]),
  });
  switch (url.hostname) {
    case 'api.open-meteo.com':
      // Windier further north, so the most southerly course is best.
      return forEachCourse((latitude) => forecast({ wind_speed_10m: 10 + (Number(latitude) - 56) * 8 }, DAYS));
    case 'ensemble-api.open-meteo.com':
      return forEachCourse(() => ensemble(15, 1, DAYS));
    case 'api.postcodes.io':
      return { json: { result: { latitude: 56.5, longitude: -2.7, admin_district: 'Angus' } } };
    case 'routing.openstreetmap.de': {
      const stops = url.pathname.split(';').length;
      return { json: { code: 'Ok', durations: [Array.from({ length: stops }, (_, i) => i * 1200)] } };
    }
    case 'raw.githubusercontent.com':
      return url.pathname.endsWith('forecasts.json')
        ? { json: { sources: { metoffice: MET_OFFICE } } }
        : { status: 404 };
    default:
      return { status: 404 };
  }
}

/** Opens the page in a new browser profile. `replies.next` can replace the answers. */
async function open(t: TestContext, viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport });
  t.after(() => context.close());
  const replies = { next: answer };
  const requests: string[] = [];
  const errors: string[] = [];
  await context.route(
    (url) => url.hostname !== 'localhost',
    (route) => {
      const url = new URL(route.request().url());
      requests.push(url.hostname);
      return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, ...replies.next(url) });
    },
  );
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(NOW);
  await page.goto(site.url);
  const headline = async (pattern: RegExp) => {
    await page.locator('#head', { hasText: pattern }).waitFor({ timeout: 5000 });
  };
  return { page, replies, requests, errors, headline };
}

test('suggests a course and tee time, and shows each course in full', async (t) => {
  const { page, errors, headline } = await open(t);
  await headline(/^Today: Peterculter, tee off at 10:00$/);
  const today = (await page.locator('#days button').first().innerText()).split('\n');
  assert.deepEqual(
    [today[0], ...today.slice(2)],
    ['Today', 'Peterculter', 'Tee off 10:00', 'Wind 19 mph', 'Gusts 15', 'Dry', '12°C'],
  );
  assert.equal(await page.locator('#days button').count(), 6);
  await page.getByText('High confidence: likely score').first().waitFor();
  assert.equal(await page.locator('#courses .c').count(), 3);
  assert.equal(await page.locator('#map g').count(), 3);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, 'the page does not scroll sideways on a phone');
  assert.deepEqual(errors, []);
});

test('says when each forecast is from, and an older one keeps its own time', async (t) => {
  const { page, replies, headline } = await open(t);
  await headline(/^Today/);
  assert.equal(await page.locator('#updated').innerText(), 'Last weather forecast 09:20 2026-12-26');
  await page.getByText('Fetched: Met Office 04:07 2026-12-26.').waitFor();
  // Only Moray: visitors cannot finish at Cruden Bay on a Saturday, so it has no comparison.
  assert.equal(await page.getByText('Fetched: Met Office* 09:20 2026-12-26.').count(), 1);
  replies.next = () => LIMIT_REPLY;
  await page.clock.setFixedTime(new Date(NOW.getTime() + 3 * 36e5));
  await page.reload();
  await headline(/^Tomorrow/);
  assert.equal(await page.locator('#updated').innerText(), 'Last weather forecast 09:20 2026-12-26');
});

test('a day tile warns of frost at tee off', async (t) => {
  const { page, replies, headline } = await open(t);
  await headline(/^Today/);
  const frosty = forecast({ soil_temperature_0cm: -1 }, DAYS);
  replies.next = (url) =>
    url.hostname === 'api.open-meteo.com' ? { json: [frosty, frosty, frosty] } : { status: 404 };
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator('#days .tile', { hasText: 'Frost' }).first().waitFor();
});

test('changing the day, wind unit and round length redraws the page, and choices are kept', async (t) => {
  const { page, headline } = await open(t);
  await headline(/^Today/);
  await page.selectOption('#unit', 'kmh');
  await page.selectOption('#len', '2');
  await page.locator('#days button').nth(2).click();
  await headline(/^Mon 28 Dec: Peterculter/);
  assert.match(await page.locator('#courses').innerText(), /km\/h, moderate/);
  await page.reload();
  await headline(/^Today/);
  assert.deepEqual([await page.inputValue('#unit'), await page.inputValue('#len')], ['kmh', '2']);
});

test('refreshing the page within two hours does not fetch the forecast again', async (t) => {
  const { page, requests, headline } = await open(t);
  await page.getByText('High confidence').first().waitFor();
  requests.length = 0;
  await page.reload();
  await headline(/^Today/);
  await page.getByText('High confidence').first().waitFor();
  assert.deepEqual(
    requests.filter((host) => host.includes('open-meteo')),
    [],
  );
});

test('a postcode gives drive times, and an added course gets one too', async (t) => {
  const { page, headline } = await open(t);
  await headline(/^Today/);
  await page.click('#youline');
  await page.fill('#postcode', 'ab101ab');
  await page.click('text=Work out drive');
  await page.getByText('Peterculter 20 min, Cruden Bay 40 min, Moray 1 hr.').waitFor();

  await page.click('#mineline');
  await page.fill('#cname', 'My <b>course</b>');
  await page.fill('#cplace', 'DD7 7JE');
  await page.click('text=Find and add');
  await page.getByText('My <b>course</b> added.').waitFor();
  await page.locator('.heads', { hasText: '1 hr 20 min drive' }).waitFor();
  assert.equal(await page.locator('#courses .c').count(), 4);
  assert.equal(await page.locator('#courses b', { hasText: /^course$/ }).count(), 0, 'a name is shown as typed');

  await page.getByRole('button', { name: 'Remove My' }).click();
  await page.getByText('My <b>course</b> removed.').waitFor();
  assert.equal(await page.locator('#list li').count(), 3);
});

test('says when the weather service has reached its limit, and shows the last forecast if there is one', async (t) => {
  const { page, replies, headline } = await open(t);
  await headline(/^Today/);
  replies.next = () => LIMIT_REPLY;
  await page.clock.setFixedTime(new Date(NOW.getTime() + 3 * 36e5));
  await page.reload();
  await page.getByText('Could not get a new forecast, so this is the last one saved.').waitFor();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await headline(/^No forecast yet$/);
  assert.match(await page.locator('#why').innerText(), /too many requests from your network/);
});
