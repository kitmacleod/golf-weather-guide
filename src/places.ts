// Finds places by postcode or name, and works out drives.

import type { Course, Position } from './types.ts';

/** An error whose message can be shown to the person as it stands. */
export class PlaceError extends Error {}

/** 'ab101ab' as 'AB10 1AB'. */
export const tidyPostcode = (text: string) =>
  text
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/(\d[A-Z]{2})$/, ' $1');
export const isPostcode = (text: string) => /^[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}$/.test(text);

const getJson = async (url: string) => (await fetch(url)).json();

/** {lat, lon, area} for a full postcode. */
export async function findPostcode(postcode: string): Promise<Position & { area?: string }> {
  const { result } = await getJson(`https://api.postcodes.io/postcodes/${encodeURIComponent(postcode)}`);
  if (!Number.isFinite(result?.latitude)) throw new PlaceError('That postcode was not found.');
  return { lat: result.latitude, lon: result.longitude, area: result.admin_district };
}

/** A place as postcodes.io sends it. */
interface PlaceReply {
  name_1: string;
  local_type: string;
  latitude: number;
  longitude: number;
  county_unitary?: string;
  district_borough?: string;
  region?: string;
  country: string;
}
export interface Place extends Position {
  name: string;
  area: string;
}

const SETTLEMENTS = /City|Town|Village|Hamlet|Suburban|Settlement/i;
const MOST_MATCHES = 6;

/** Up to six UK towns and villages that match: [{name, area, lat, lon}]. */
export async function findPlaces(query: string): Promise<Place[]> {
  const { result } = await getJson(`https://api.postcodes.io/places?limit=20&q=${encodeURIComponent(query)}`);
  return ((result || []) as PlaceReply[])
    .filter((place) => SETTLEMENTS.test(place.local_type) && Number.isFinite(place.latitude))
    .slice(0, MOST_MATCHES)
    .map((place) => ({
      name: place.name_1,
      area: place.county_unitary || place.district_borough || place.region || place.country,
      lat: place.latitude,
      lon: place.longitude,
    }));
}

/** Minutes by car to each course, in order; null where there is no route. */
export async function driveMinutes({ lat, lon }: Position, courses: Course[]): Promise<(number | null)[]> {
  // Three decimal places is about 100 metres, which is enough for a drive and shares less.
  const stops = [[lon.toFixed(3), lat.toFixed(3)], ...courses.map((course) => course.gate)];
  const reply = await getJson(
    `https://routing.openstreetmap.de/routed-car/table/v1/driving/${stops.join(';')}?sources=0&annotations=duration`,
  );
  const seconds: (number | null)[] | undefined = reply.durations?.[0]?.slice(1);
  if (reply.code !== 'Ok' || !seconds || seconds.every((value) => value === null)) {
    throw new PlaceError('No road route was found from there.');
  }
  return seconds.map((value) => (value === null ? null : Math.round(value / 60)));
}
