// Made-up weather for the tests, in the shape Open-Meteo gives.

const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);
const CALM = {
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

/** Calm, mild and dry weather with any part changed, to a value or a function of the hour index. */
export function forecast(changes = {}, days = DAYS) {
  const time = days.flatMap((day) => HOURS.map((hour) => `${day}T${hour}`));
  const series = Object.entries({ ...CALM, ...changes }).map(([key, value]) => [
    key,
    time.map((_, i) => (typeof value === 'function' ? value(i) : value)),
  ]);
  return {
    hourly: { time, ...Object.fromEntries(series) },
    daily: {
      time: days,
      sunrise: days.map((day) => `${day}T08:47`),
      sunset: days.map((day) => `${day}T15:28`),
    },
  };
}

/** An ensemble whose members differ from an average wind by up to `spread` mph either way. */
export function ensemble(wind, spread, days = DAYS) {
  const { time } = forecast({}, days).hourly;
  const members = 20;
  const hourly = { time };
  for (let member = 0; member < members; member++) {
    const suffix = member ? `_member${member}` : '';
    const offset = (spread * (member - (members - 1) / 2)) / ((members - 1) / 2);
    hourly[`wind_speed_10m${suffix}`] = time.map(() => wind + offset);
    hourly[`precipitation${suffix}`] = time.map(() => 0);
  }
  return { hourly };
}
