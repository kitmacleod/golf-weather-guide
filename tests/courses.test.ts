import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILT_IN, feeOn, pickCourses, publishedPrices } from '../src/courses.ts';
import { FORECAST_URLS } from '../src/forecasts.ts';
import { isPostcode, tidyPostcode } from '../src/places.ts';
import type { Course, SavedCourse, Settings } from '../src/types.ts';

const [peterculter, crudenBay, moray] = BUILT_IN;
const names = (courses: Course[]) => courses.map((course) => course.name);
const saved = (name: string, links?: boolean): SavedCourse => ({ name, place: 'Angus', lat: 56.5, lon: -2.7, links });

test('people can hide built-in courses and add up to three', () => {
  assert.deepEqual(pickCourses({}), BUILT_IN);
  const own = [saved('A', true), saved('B', false), saved('C'), saved('D')];
  const courses = pickCourses({ hidden: ['Cruden Bay'], own });
  assert.deepEqual(names(courses), ['Peterculter', 'Moray, Lossiemouth', 'A', 'B', 'C']);
  assert.deepEqual([courses[2].drain, courses[3].drain], [0.5, 1]);
});

test('damaged settings, or hiding everything, still give the built-in courses', () => {
  const damaged = [null, { hidden: names(BUILT_IN) }, { own: 'x', hidden: 3 }, { own: [null, { name: 'Z' }] }];
  for (const settings of damaged) assert.deepEqual(pickCourses(settings as Partial<Settings> | null), BUILT_IN);
});

test('a forecast is asked for at the course', () =>
  assert.match(FORECAST_URLS.main(pickCourses({ own: [saved('A')] }).slice(-1)), /latitude=56.5&longitude=-2.7&/));

test('fees follow the season and the weekend', () => {
  const pounds = (course: Course, day: string) => feeOn(course, day)?.pounds;
  assert.equal(pounds(crudenBay, '2026-12-26'), 120);
  assert.equal(pounds(crudenBay, '2027-06-05'), 265);
  assert.equal(pounds(crudenBay, '2027-06-07'), 245);
  assert.equal(pounds(crudenBay, '2027-05-01'), undefined);
  assert.equal(pounds(moray, '2027-01-02'), 150);
  assert.equal(feeOn(moray, '2026-12-26')?.about, true);
});

test("only prices from the club's own page are checked against it", () => {
  assert.deepEqual(publishedPrices(peterculter), []);
  assert.deepEqual(publishedPrices(crudenBay), [120, 170, 175, 245, 265]);
  assert.deepEqual(publishedPrices(moray), [70, 120, 150, 240]);
});

test('postcodes are tidied and checked', () => {
  assert.equal(tidyPostcode(' ab10-1ab '), 'AB10 1AB');
  assert.ok(isPostcode('AB10 1AB') && isPostcode('DD7 7JE'));
  assert.ok(!isPostcode(tidyPostcode('Carnoustie')) && !isPostcode('AB10'));
});
