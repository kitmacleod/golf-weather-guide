import { weekday } from './time.ts';
import type { AddedCourse, BuiltInCourse, Course, Fee, SavedCourse, Settings } from './types.ts';

/**
 * The courses everyone sees. People can add their own in the app, kept on their device.
 *
 * drain      share of recent rain that still matters (links are sandy)
 * gate       clubhouse as [longitude, latitude], for the drive
 * visitors   earliest visitor tee time by weekday (0 = Sunday)
 * fees       visitor price for 18 holes, checked on 26 December 2026. `weekend` applies on
 *            Saturdays and Sundays. `about` marks a price that is not from the club's own current page.
 *            scripts/course-status.ts warns when a club's fee page changes.
 */
export const BUILT_IN: BuiltInCourse[] = [
  {
    name: 'Peterculter',
    kind: 'Parkland by the River Dee',
    lat: 57.0886,
    lon: -2.2676,
    drain: 1,
    gate: [-2.2674, 57.0876],
    phone: '01224 735245',
    statusPage: 'https://www.petercultergolfclub.co.uk/course',
    visitors: {},
    fees: [{ from: '2026-01-01', to: '2027-12-31', week: 35, about: true }],
  },
  {
    name: 'Cruden Bay',
    kind: 'Links on the Buchan coast',
    lat: 57.4185,
    lon: -1.859,
    drain: 0.5,
    gate: [-1.8622, 57.4144],
    phone: '01779 812285',
    statusPage: 'https://crudenbaygolfclub.co.uk/visitors/visitor-information/',
    feesPage: 'https://crudenbaygolfclub.co.uk/visitors/green-fees',
    visitors: { 6: 14, 0: 12.5 },
    fees: [
      { from: '2026-11-02', to: '2027-03-28', week: 120 },
      { from: '2027-03-29', to: '2027-04-30', week: 170, weekend: 175 },
      { from: '2027-05-02', to: '2027-10-04', week: 245, weekend: 265 },
      { from: '2027-10-06', to: '2027-10-31', week: 170, weekend: 175 },
    ],
  },
  {
    name: 'Moray, Lossiemouth',
    kind: 'Links on the Moray Firth',
    lat: 57.719,
    lon: -3.316,
    drain: 0.5,
    gate: [-3.2967, 57.7206],
    phone: '01343 812018',
    feesPage: 'https://www.moraygolf.co.uk/green-fees',
    visitors: {},
    fees: [
      { from: '2026-11-01', to: '2026-12-31', week: 80, about: true },
      { from: '2027-01-01', to: '2027-03-31', week: 150, other: 'New Course £70' },
      { from: '2027-04-01', to: '2027-10-31', week: 240, other: 'New Course £120' },
      { from: '2027-11-01', to: '2027-12-31', week: 150, other: 'New Course £70' },
    ],
  },
];

/** Each course uses more of the free weather allowance, so the number people can add is capped. */
export const MAX_ADDED = 3;

const isValidAdded = (saved: Partial<SavedCourse> | null): saved is SavedCourse =>
  typeof saved?.name === 'string' &&
  typeof saved.place === 'string' &&
  Number.isFinite(saved.lat) &&
  Number.isFinite(saved.lon);

/** Turns a course that someone saved, {name, place, lat, lon, links}, into a full course. */
export function addedCourse({ name, place, lat, lon, links }: SavedCourse): AddedCourse {
  return {
    name,
    kind: `${links ? 'Links' : 'Parkland'}, ${place}`,
    lat,
    lon,
    drain: links ? 0.5 : 1,
    gate: [lon, lat],
    visitors: {},
    fees: [],
    isAdded: true,
  };
}

/** Built-in courses that are not hidden, then the ones this person added. Ignores damaged settings. */
export function pickCourses(settings: Partial<Settings> | null): Course[] {
  const hidden = Array.isArray(settings?.hidden) ? settings.hidden : [];
  const added = Array.isArray(settings?.own) ? settings.own : [];
  const courses: Course[] = [
    ...BUILT_IN.filter((course) => !hidden.includes(course.name)),
    ...added.filter(isValidAdded).slice(0, MAX_ADDED).map(addedCourse),
  ];
  return courses.length ? courses : BUILT_IN;
}

/** The visitor fee on a day, with the price in `pounds`, or null when it is not known. */
export function feeOn(course: Course, day: string): (Fee & { pounds: number }) | null {
  const season = course.fees.find(({ from, to }) => day >= from && day <= to);
  if (!season) return null;
  const isWeekend = [0, 6].includes(weekday(day));
  return { ...season, pounds: isWeekend && season.weekend ? season.weekend : season.week };
}

/** Every price that the club's own fees page should show. */
export function publishedPrices(course: Course): number[] {
  const prices = course.fees
    .filter((fee) => !fee.about)
    .flatMap(({ week, weekend, other }) => [week, weekend ?? 0, Number(other?.match(/£(\d+)/)?.[1] ?? 0)]);
  return [...new Set(prices.filter(Boolean))].sort((a, b) => a - b);
}

/** The name without its town, for small spaces. */
export const shortName = (course: Course) => course.name.split(',')[0];
