// Fetches forecasts and course status, and keeps them on this device so that opening or
// refreshing the page does not fetch them again.
import { read, removeWhere, write } from './storage.ts';
import { HOUR_MS } from './time.ts';
import type { Course, Ensemble, Feed, Forecast, HourlyKey, MetForecast, Notice, Position } from './types.ts';

export const KEEP_MS = 2 * HOUR_MS;
const PREFIX = 'golf-kept-';

const HOURLY: HourlyKey[] = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation',
  'snow_depth',
  'wind_speed_10m',
  'wind_gusts_10m',
  'cloud_cover',
  'visibility',
  'weather_code',
  'soil_temperature_0cm',
  'is_day',
];
const COMMON = 'forecast_days=6&wind_speed_unit=mph&timezone=Europe%2FLondon';
const places = (courses: Position[]) =>
  `latitude=${courses.map((course) => course.lat)}&longitude=${courses.map((course) => course.lon)}`;

/** Addresses that take a list of courses. */
export const FORECAST_URLS = {
  main: (courses: Position[]) =>
    `https://api.open-meteo.com/v1/forecast?${places(courses)}&hourly=${HOURLY}&daily=sunrise,sunset&past_days=2&${COMMON}`,
  /** 51 versions of the same forecast, to see how far they agree. */
  spread: (courses: Position[]) =>
    `https://ensemble-api.open-meteo.com/v1/ensemble?${places(courses)}&hourly=wind_speed_10m,precipitation&models=ecmwf_ifs025_ensemble&past_days=2&${COMMON}`,
  /** The Met Office forecast through Open-Meteo, for courses that the direct feed does not cover. */
  met: (courses: Position[]) =>
    `https://api.open-meteo.com/v1/forecast?${places(courses)}&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m&models=ukmo_seamless&${COMMON}`,
};

/** What each kind of forecast gives for one course. */
interface ForecastKinds {
  main: Forecast;
  spread: Ensemble;
  met: MetForecast;
}
type ForecastKind = keyof ForecastKinds;

/** What each scheduled job writes, by course or by service. */
interface FeedKinds {
  status: Record<string, Notice>;
  feeds: Record<string, Feed>;
}
type FeedKind = keyof FeedKinds;

interface Kept<T> {
  at: number;
  url: string;
  data: T;
}

/** Files that the repository's scheduled jobs write to its `status` branch. */
const JOB_FILES = 'https://raw.githubusercontent.com/kitmacleod/golf-weather-guide/status';
const FEEDS: Record<FeedKind, { url: string; field: string }> = {
  status: { url: `${JOB_FILES}/status.json`, field: 'courses' },
  feeds: { url: `${JOB_FILES}/forecasts.json`, field: 'sources' },
};

const isFresh = (kept: Kept<unknown> | null | undefined): boolean => {
  if (!kept) return false;
  const age = Date.now() - kept.at;
  return age >= 0 && age < KEEP_MS;
};

async function fetchJson(url: string) {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok || data.error) throw new Error(data.reason || `HTTP ${response.status}`);
  return data;
}

/** What a scheduled job last wrote: 'status' (course notices) or 'feeds' (direct forecasts). */
export async function loadFeed<K extends FeedKind>(name: K): Promise<FeedKinds[K]> {
  const { url, field } = FEEDS[name];
  const saved = read<Kept<Record<string, FeedKinds[K]>>>(PREFIX + name);
  const kept = saved?.url === url ? saved : null;
  if (kept && isFresh(kept)) return kept.data[field];
  try {
    const data = await fetchJson(url);
    if (!data[field]) throw new Error('unexpected reply');
    write(PREFIX + name, { at: Date.now(), url, data });
    return data[field];
  } catch (error) {
    if (kept) return kept.data[field];
    throw error;
  }
}

const keyFor = (name: string, { lat, lon }: Position) => `${PREFIX}${name}-${lat},${lon}`;

/**
 * One kind of forecast ('main', 'spread' or 'met') for every course, in order. Each course is kept separately, so
 * adding one only fetches that one. Falls back to older saved forecasts when the service fails.
 * Gives {forecasts, fetchedAt, error}; a course's forecast is undefined when there is none. Throws when no course has one.
 */
export async function loadForecasts<K extends ForecastKind>(
  name: K,
  courses: Course[],
): Promise<{ forecasts: (ForecastKinds[K] | undefined)[]; fetchedAt: number; error: Error | null }> {
  const url = FORECAST_URLS[name];
  const kept = new Map<Course, Kept<ForecastKinds[K]>>();
  for (const course of courses) {
    const saved = read<Kept<ForecastKinds[K]>>(keyFor(name, course));
    if (saved?.url === url([course])) kept.set(course, saved);
  }

  const wanted = courses.filter((course) => !isFresh(kept.get(course)));
  let error: Error | null = null;
  if (wanted.length) {
    try {
      const reply = [await fetchJson(url(wanted))].flat();
      if (reply.length !== wanted.length) throw new Error('unexpected reply');
      wanted.forEach((course, i) => {
        const fresh = { at: Date.now(), url: url([course]), data: reply[i] };
        kept.set(course, fresh);
        write(keyFor(name, course), fresh);
      });
    } catch (e) {
      error = e as Error;
    }
  }

  if (!kept.size) throw error || new Error('no forecast');
  return {
    forecasts: courses.map((course) => kept.get(course)?.data),
    fetchedAt: Math.min(...[...kept.values()].map(({ at }) => at)),
    error,
  };
}

/** Drops saved forecasts for courses that are no longer shown. */
export function forgetOtherCourses(courses: Course[]): void {
  const current = new Set([
    ...Object.keys(FEEDS).map((name) => PREFIX + name),
    ...courses.flatMap((course) => Object.keys(FORECAST_URLS).map((name) => keyFor(name, course))),
  ]);
  removeWhere((key) => key === 'golf-forecast' || (key.startsWith(PREFIX) && !current.has(key)));
}
