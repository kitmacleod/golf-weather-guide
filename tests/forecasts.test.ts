import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDue, type MetOfficeStep, readMetOffice, readOpenWeather } from '../scripts/forecasts.ts';
import { HOUR_MS, ukStamp, ukTime } from '../src/time.ts';

const START = Date.parse('2026-12-27T09:00Z');

test('times are UK local, summer included', () => {
  assert.equal(ukTime(START), '2026-12-27T09:00');
  assert.equal(ukTime(Date.parse('2027-07-01T09:00Z')), '2027-07-01T10:00');
  assert.equal(ukStamp(START), '09:00 2026-12-27');
});

test('OpenWeather three-hour steps become hours, in mph, with the rain shared out', () => {
  const forecast = readOpenWeather({
    list: [
      { dt: START / 1000, main: { temp: 4 }, wind: { speed: 4, gust: 8 } },
      { dt: START / 1000 + 3 * 3600, main: { temp: 7 }, wind: { speed: 10, gust: 15 }, rain: { '3h': 3 } },
    ],
  });
  assert.deepEqual(forecast.time, ['2026-12-27T09:00', '2026-12-27T10:00', '2026-12-27T11:00', '2026-12-27T12:00']);
  assert.deepEqual(forecast.rain, [0, 1, 1, 1]);
  assert.deepEqual(forecast.temp, [4, 5, 6, 7]);
  assert.equal(forecast.wind[3], 22.37);
  assert.equal(forecast.gust[1], 33.55);
});

test('Met Office hourly steps run on into three-hourly ones without overlap', () => {
  const step = (hour: number, weather: Partial<MetOfficeStep>): MetOfficeStep => ({
    time: new Date(START + hour * HOUR_MS).toISOString(),
    windSpeed10m: 5,
    max10mWindGust: 9,
    totalPrecipAmount: 0,
    ...weather,
  });
  const reply = (...timeSeries: MetOfficeStep[]) => ({ features: [{ properties: { timeSeries } }] });
  const between = (minScreenAirTemp: number, maxScreenAirTemp: number) => ({ minScreenAirTemp, maxScreenAirTemp });
  const forecast = readMetOffice(
    reply(step(0, { screenTemperature: 5 }), step(1, { screenTemperature: 6 })),
    reply(step(-2, between(9, 9)), step(1, between(9, 9)), step(4, { ...between(8, 10), totalPrecipAmount: 6 })),
  );
  assert.deepEqual(forecast.temp, [5, 6, 7, 8, 9]);
  assert.deepEqual(forecast.rain, [0, 0, 2, 2, 2]);
});

test('a new forecast is fetched once after 4 am and once after 12 noon, UK time', () => {
  const due = (fetched: string | undefined, now: string) => isDue(fetched, Date.parse(now));
  assert.equal(due(undefined, '2026-12-27T09:00Z'), true);
  assert.equal(due('2026-12-26T16:27Z', '2026-12-27T03:59Z'), false);
  assert.equal(due('2026-12-26T16:27Z', '2026-12-27T04:07Z'), true);
  assert.equal(due('2026-12-27T04:07Z', '2026-12-27T08:37Z'), false);
  assert.equal(due('2026-12-27T08:37Z', '2026-12-27T12:07Z'), true);
  assert.equal(due('2026-12-27T12:07Z', '2026-12-27T16:37Z'), false);
  // In summer, 4 am in the UK is 3 am UTC.
  assert.equal(due('2027-07-01T12:00Z', '2027-07-02T03:07Z'), true);
  assert.equal(due('2027-07-01T12:00Z', '2027-07-02T02:59Z'), false);
});
