// Made-up weather for the tests, in the shape Open-Meteo gives.

import type { Ensemble, Forecast, HourlyKey, MemberRainKey, MemberWindKey } from '../src/types.ts';

const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);
const CALM: Record<HourlyKey, number> = {
  temperature_2m: 12,
  apparent_temperature: 10,
  precipitation: 0,
  snow_depth: 0,
  wind_speed_10m: 8,
  wind_gusts_10m: 15,
  cloud_cover: 80,
  visibility: 20000,
  weather_code: 2,
  soil_temperature_0cm: 8,
  is_day: 1,
};

export const DAYS = ['2026-12-23', '2026-12-24', '2026-12-25'];

type Value = number | null;
/** One value for every hour, or a function of the hour's index. */
export type Changes = Partial<Record<HourlyKey, Value | ((i: number) => Value)>>;

/** Calm, mild and dry weather with any part changed. */
export function forecast(changes: Changes = {}, days = DAYS): Forecast {
  const time = days.flatMap((day) => HOURS.map((hour) => `${day}T${hour}`));
  const values = { ...CALM, ...changes };
  const series = (key: HourlyKey) => {
    const value = values[key];
    return time.map((_, i) => (typeof value === 'function' ? value(i) : value));
  };
  return {
    hourly: {
      time,
      temperature_2m: series('temperature_2m'),
      apparent_temperature: series('apparent_temperature'),
      precipitation: series('precipitation'),
      snow_depth: series('snow_depth'),
      wind_speed_10m: series('wind_speed_10m'),
      wind_gusts_10m: series('wind_gusts_10m'),
      cloud_cover: series('cloud_cover'),
      visibility: series('visibility'),
      weather_code: series('weather_code'),
      soil_temperature_0cm: series('soil_temperature_0cm'),
      is_day: series('is_day'),
    },
    daily: {
      time: days,
      sunrise: days.map((day) => `${day}T08:47`),
      sunset: days.map((day) => `${day}T15:28`),
    },
  };
}

/** An ensemble whose members differ from an average wind by up to `spread` mph either way. */
export function ensemble(wind: number, spread: number, days = DAYS): Ensemble {
  const { time } = forecast({}, days).hourly;
  const members = 20;
  const hourly: Ensemble['hourly'] = { time };
  for (let member = 0; member < members; member++) {
    const suffix = member ? `_member${member}` : '';
    const offset = (spread * (member - (members - 1) / 2)) / ((members - 1) / 2);
    hourly[`wind_speed_10m${suffix}` as MemberWindKey] = time.map(() => wind + offset);
    hourly[`precipitation${suffix}` as MemberRainKey] = time.map(() => 0);
  }
  return { hourly };
}
