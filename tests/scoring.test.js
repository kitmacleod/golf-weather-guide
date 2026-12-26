import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILT_IN } from '../src/courses.js';
import { compareRound, confidence, frost, lastTee, scoreRound, toComparable } from '../src/scoring.js';
import { clock } from '../src/time.js';
import { ensemble, forecast } from './weather.js';

const [parkland, links] = BUILT_IN;
const DAY = '2026-12-25';
const MIDNIGHT = 48;
const TEN = MIDNIGHT + 10;

const score = (weather, { course = links, start = TEN, hours = 4, maxWind = 20 } = {}) =>
  scoreRound(course, weather, start, hours, maxWind);
const points = (round, id) => round.factors.find((factor) => factor.id === id)?.points;

test('a calm, mild, dry day scores 100', () => assert.equal(score(forecast()).score, 100));

test('average wind and gusts both cost, by the wind the golfer is happy with', () => {
  const windy = forecast({ wind_speed_10m: 25, wind_gusts_10m: 40 });
  const [at10, at20, at30] = [10, 20, 30].map((maxWind) => score(windy, { maxWind }).score);
  assert.equal(at20, 45);
  assert.ok(at30 > at20 && at20 > at10);
});

test('an average of 30 mph is never better than tough, but just under it can be', () => {
  const at = (wind) => score(forecast({ wind_speed_10m: wind, wind_gusts_10m: wind }), { maxWind: 30 }).score;
  assert.ok(at(30) <= 54);
  assert.ok(at(29) > 54);
});

test('rain the day before costs parkland more than links', () => {
  const wet = forecast({ precipitation: (i) => (i >= 36 && i < 48 ? 1.5 : 0) });
  assert.ok(points(score(wet, { course: parkland }), 'wet') > points(score(wet), 'wet'));
  assert.equal(points(score(wet), 'rain'), 0);
});

test('rain stamped at tee-off fell before the round, and rain stamped at the finish fell in it', () => {
  const rainAt = (hour) => points(score(forecast({ precipitation: (i) => (i === hour ? 5 : 0) })), 'rain');
  assert.equal(rainAt(TEN), 0);
  assert.equal(rainAt(TEN + 4), 35);
});

test('the round length sets which weather counts, and a part hour counts in full', () => {
  const rain = forecast({ precipitation: (i) => (i === TEN + 3 ? 4 : 0) });
  assert.ok(points(score(rain, { hours: 2.5 }), 'rain') > 0);
  assert.equal(points(score(rain, { hours: 2 }), 'rain'), 0);
});

test('frost is described by how hard it was and whether it has thawed', () => {
  const cases = [
    [-3, 'Ground frozen for a day or more'],
    [(i) => (i >= MIDNIGHT && i <= TEN ? -3 : 5), 'Hard frost at tee off'],
    [(i) => (i >= TEN - 2 && i <= TEN ? -1 : 5), 'Frost at tee off'],
    [(i) => (i > TEN ? -1 : 5), 'Frost forming during the round'],
    [(i) => (i >= 24 && i < TEN - 3 ? -3 : 5), 'Hard frost, still thawing'],
    [(i) => (i >= MIDNIGHT && i < TEN - 2 ? -1 : 5), 'Overnight frost, thawed'],
    [2, 'Close to frost overnight'],
    [8, 'None'],
  ];
  for (const [ground, text] of cases) {
    assert.equal(frost(forecast({ soil_temperature_0cm: ground }).hourly, TEN, 4).text, text);
  }
});

test('a missing ground temperature is estimated from a clear, still night', () => {
  const clear = forecast({
    soil_temperature_0cm: null,
    temperature_2m: 2,
    is_day: (i) => (i >= TEN - 2 && i <= TEN ? 0 : 1),
    cloud_cover: 10,
    wind_speed_10m: 3,
  });
  assert.equal(frost(clear.hourly, TEN, 4).points, 28);
});

test('snow, thunder and thick fog are listed only when they apply', () => {
  const found = (changes) => score(forecast(changes)).factors.slice(6);
  assert.deepEqual(found({}), []);
  assert.deepEqual(
    found({ snow_depth: 0.03, weather_code: 95, visibility: 200 }).map(({ id, points: cost }) => [id, cost]),
    [
      ['snow', 80],
      ['thunder', 60],
      ['fog', 25],
    ],
  );
});

test('rounds finish at least half an hour before sunset', () => {
  const light = (weather, hour) =>
    score(weather, { start: MIDNIGHT + hour }).factors.find(({ id }) => id === 'dark')?.text;
  const weather = forecast();
  assert.deepEqual(
    [4, 2.5, 5].map((hours) => clock(lastTee(weather, DAY, hours))),
    ['10:58', '12:28', '09:58'],
  );
  assert.equal(light(weather, 8), 'Starts before sunrise');
  assert.equal(light(weather, 10), undefined);
  assert.equal(light(weather, 11), 'Finishes too close to sunset');
  assert.equal(light(weather, 12), 'Finishes after sunset');
  weather.daily.sunset = weather.daily.sunset.map((time) => time.replace('15:28', '15:30'));
  assert.equal(light(weather, 11), undefined);
});

test('missing data gives no score rather than a wrong one', () =>
  assert.equal(score(forecast({ wind_gusts_10m: null })), null));

test('confidence falls as the versions of the forecast disagree', () => {
  const weather = forecast({ wind_speed_10m: 18, wind_gusts_10m: 27 });
  const round = { ...score(weather), time: weather.hourly.time[TEN] };
  const close = confidence(round, ensemble(18, 1), 4, 20);
  const wide = confidence(round, ensemble(18, 14), 4, 20);
  assert.equal(close.level, 'high');
  assert.equal(wide.level, 'low');
  assert.ok(wide.score[0] < close.score[0]);
  assert.ok(close.score[0] <= round.score && close.score[1] >= round.score);
  assert.equal(confidence(round, undefined, 4, 20), null);
});

test('a comparison matches the app on the same weather, and changes only what the other service says', () => {
  const weather = forecast({
    soil_temperature_0cm: (i) => (i >= MIDNIGHT && i < TEN - 2 ? -1 : 5),
    wind_speed_10m: 14,
  });
  const round = { ...score(weather, { hours: 2.5 }), time: weather.hourly.time[TEN] };
  const same = toComparable(weather);
  const compare = (other) => compareRound(round, other, 2.5, 20);
  assert.equal(compare(same).score, round.score);
  assert.ok(compare({ ...same, wind: same.wind.map(() => 32) }).score <= 54);
  assert.equal(compare({ ...same, time: [] }), null);
  assert.equal(compare(undefined), null);
});
