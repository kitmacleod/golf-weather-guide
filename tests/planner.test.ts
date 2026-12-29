import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILT_IN } from '../src/courses.ts';
import { dayOptions, outlook, ranked, readNotice, reason, startHours } from '../src/planner.ts';
import { forecast } from './weather.ts';
import type { Candidate, Choices } from '../src/types.ts';

const DAY = '2026-12-25';
const EVENING_BEFORE = '2026-12-24T21:00';
const ANY_TIME: Choices = { tee: 'any', hours: 4, maxWind: 20 };

/** The built-in courses in calm weather, with changes by position. */
const candidates = (changes: Partial<Candidate>[] = [], weather = () => forecast()): Candidate[] =>
  BUILT_IN.map((course, i) => ({ course, forecast: weather(), ...changes[i] }));
const withWinds = (...winds: number[]) =>
  candidates(winds.map((wind) => ({ forecast: forecast({ wind_speed_10m: wind }) })));

test('tee times stay in daylight, and hours already gone are left out', () => {
  const hours = (length: number, earliest: string) => startHours(forecast(), DAY, length, earliest);
  assert.deepEqual(hours(4, EVENING_BEFORE), [9, 10]);
  assert.deepEqual(hours(4, '2026-12-25T09:20'), [10]);
  assert.deepEqual(hours(2.5, EVENING_BEFORE), [9, 10, 11, 12]);
  assert.deepEqual(hours(5, EVENING_BEFORE), [9]);
});

test('the calmer course comes first, with the reason', () => {
  const best = ranked(dayOptions(withWinds(8, 30, 20), DAY, ANY_TIME, EVENING_BEFORE)).map(({ round }) => round);
  assert.deepEqual(
    best.map(({ course }) => course.name),
    ['Peterculter', 'Moray, Lossiemouth', 'Cruden Bay'],
  );
  assert.equal(reason(best), 'Peterculter has less wind than Moray, Lossiemouth, the next best.');
});

test('when courses are level, the reason points to a clearly shorter drive', () => {
  const [first, second] = ranked(dayOptions(candidates(), DAY, ANY_TIME, EVENING_BEFORE)).map(({ round }) => round);
  assert.match(reason([first, second]), /so pick whichever suits you\.$/);
  assert.match(
    reason([
      { ...first, driveMinutes: 95 },
      { ...second, driveMinutes: 20 },
    ]),
    /Cruden Bay is the shorter drive by 1 hr 15 min\.$/,
  );
});

test('the outlook gives every course each day, and leaves out rounds that end too late', () => {
  const noon = '2026-12-24T12:00';
  const days = ['2026-12-24', DAY];
  const [today, tomorrow] = outlook(withWinds(8, 30, 20), days, ANY_TIME, noon);
  assert.ok(today.options.every(({ round, why }) => !round && why === 'No time left in daylight'));
  assert.equal(today.best, undefined);
  assert.equal(tomorrow.best?.course.name, 'Peterculter');
  assert.ok(tomorrow.options.every(({ course, round }, i) => course === BUILT_IN[i] && round));
  assert.equal(outlook(withWinds(8, 30, 20), days, { ...ANY_TIME, tee: '13' }, noon)[1].best, undefined);
});

test("visitors wait for the club's weekend times, and members do not", () => {
  const saturday = '2026-12-26';
  const weather = () => forecast({}, ['2026-12-24', '2026-12-25', saturday]);
  const crudenBay = 1;
  const moray = 2;
  const options = (changes: Partial<Candidate>[] = [], choices: Partial<Choices> = {}) =>
    dayOptions(candidates(changes, weather), saturday, { ...ANY_TIME, ...choices }, EVENING_BEFORE);
  assert.equal(options()[crudenBay].why, 'Visitors only from 14:00, too late to finish');
  assert.equal(options([], { tee: '10' })[crudenBay].why, 'Visitors only from 14:00');
  assert.ok(options([{}, { isMember: true }])[crudenBay].round);
  assert.ok(options()[moray].round);
});

test('a long drive rules out early tee times today', () => {
  const now = '2026-12-25T08:30';
  const drives = candidates([{ driveMinutes: 20 }, { driveMinutes: 80 }, { driveMinutes: 120 }]);
  const [near, middle, far] = dayOptions(drives, DAY, ANY_TIME, now);
  assert.equal(near.round?.teeHour, 9);
  assert.equal(middle.round?.teeHour, 10);
  assert.equal(far.why, 'Too far to drive and still finish in daylight');
  assert.equal(dayOptions(drives, DAY, { ...ANY_TIME, tee: '9' }, now)[1].why, 'Too far to drive in time');
});

test('a chosen tee time that cannot work says why', () => {
  const why = (tee: string, now: string) => dayOptions(candidates(), DAY, { ...ANY_TIME, tee }, now)[0].why;
  assert.equal(why('9', '2026-12-25T09:30'), 'That tee time has passed');
  assert.equal(why('12', EVENING_BEFORE), 'Too late: tee off by 10:58');
});

test('club notices are read', () => {
  const read = (text: string) => Object.values(readNotice(text) ?? {});
  const winter = 'Course open, 16 holes winter greens until next course inspection. Fairway mats in use.';
  assert.deepEqual(readNotice(winter), { isClosed: false, hasWinterGreens: true, hasMats: true });
  assert.deepEqual(read('Championship & St Olaf Course: Frost Courses (Mats in use on fairway)'), [false, true, true]);
  assert.deepEqual(read('Course closed due to frost'), [true, false, false]);
  assert.deepEqual(read('Course open'), [false, false, false]);
  assert.equal(readNotice(undefined), null);
});

test('a notice counts today and tomorrow only, and a closed course is left out today', () => {
  const option = (text: string, now: string) => dayOptions(candidates([{ notice: { text } }]), DAY, ANY_TIME, now)[0];
  assert.equal(option('Winter greens', '2026-12-25T07:00').round?.score, 90);
  assert.equal(option('Winter greens', '2026-12-24T07:00').round?.score, 90);
  assert.equal(option('Winter greens', '2026-12-23T07:00').round?.score, 100);
  assert.equal(option('Course closed', '2026-12-25T07:00').why, 'The club says it is closed');
  assert.equal(option('Course closed', '2026-12-24T07:00').round?.score, 70);
});

test('a course without a forecast is left out, not scored', () => {
  const options = dayOptions(candidates([{}, { forecast: undefined }]), DAY, ANY_TIME, EVENING_BEFORE);
  assert.equal(options[1].why, 'No forecast yet');
  assert.ok(options[0].round && options[2].round);
});
