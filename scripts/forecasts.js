// Fetches the Met Office and OpenWeather forecasts, whose keys must stay private, for the app to compare.
//   node scripts/forecasts.js <output file>
// Fetches once after 4 am and once after 12 noon, UK time, however often it is started. Set FORCE=1 to fetch anyway.
// Keys come from MET_OFFICE_KEY and OPENWEATHER_KEY in the environment. Either can be missing.
import { BUILT_IN } from '../src/courses.js';
import { DAY_MS, HOUR_MS, hourOf, ukTime } from '../src/time.js';
import { isMain, readJson, request, writeJson } from './files.js';

const MPH_PER_METRE_A_SECOND = 2.236936;
/** The longest gap between two forecast times that is filled in, in hours. */
const LONGEST_STEP = 6;

/** The hours of the day, UK time, after which a new forecast is wanted. */
const FETCH_HOURS = [4, 12];

const twoPlaces = (number) => (Number.isFinite(number) ? Math.round(number * 100) / 100 : null);
const getJson = async (url, headers) => (await request(url, headers)).json();

/**
 * Turns forecast points, in time order, into hourly lists stamped like Open-Meteo: temperature and wind at the
 * hour, rain and gust for the hour before it. Each point is {at (ms), hours, temp, wind, gust, rain}, where rain
 * and gust cover the `hours` that end at `at`.
 */
function toHourly(points) {
  const hourly = { time: [], temp: [], wind: [], gust: [], rain: [] };
  points.forEach((point, i) => {
    const previous = points[i - 1] ?? point;
    const step = i ? Math.round((point.at - previous.at) / HOUR_MS) : 1;
    if (step < 1 || step > LONGEST_STEP) return;
    for (let hour = 1; hour <= step; hour++) {
      const between = (key) => previous[key] + (point[key] - previous[key]) * (hour / step);
      hourly.time.push(ukTime(point.at - (step - hour) * HOUR_MS));
      hourly.temp.push(twoPlaces(between('temp')));
      hourly.wind.push(twoPlaces(between('wind')));
      hourly.gust.push(twoPlaces(point.gust));
      hourly.rain.push(twoPlaces(point.rain / point.hours));
    }
  });
  return hourly;
}

/** The Met Office gives two days hour by hour and a week in three-hour steps. */
export function readMetOffice(hourlyReply, threeHourlyReply) {
  const points = (reply, hours) =>
    (reply?.features?.[0]?.properties?.timeSeries || []).map((step) => ({
      at: Date.parse(step.time),
      hours,
      temp: step.screenTemperature ?? (step.maxScreenAirTemp + step.minScreenAirTemp) / 2,
      wind: step.windSpeed10m * MPH_PER_METRE_A_SECOND,
      gust: (step.max10mWindGust ?? step.windGustSpeed10m) * MPH_PER_METRE_A_SECOND,
      rain: step.totalPrecipAmount ?? 0,
    }));
  const detailed = points(hourlyReply, 1);
  const end = detailed.at(-1)?.at ?? -Infinity;
  return toHourly([...detailed, ...points(threeHourlyReply, 3).filter((point) => point.at > end)]);
}

export function readOpenWeather(reply) {
  return toHourly(
    (reply?.list || []).map((step) => ({
      at: step.dt * 1000,
      hours: 3,
      temp: step.main.temp,
      wind: step.wind.speed * MPH_PER_METRE_A_SECOND,
      gust: (step.wind.gust ?? step.wind.speed) * MPH_PER_METRE_A_SECOND,
      rain: (step.rain?.['3h'] || 0) + (step.snow?.['3h'] || 0),
    })),
  );
}

const SERVICES = [
  {
    name: 'metoffice',
    keyName: 'MET_OFFICE_KEY',
    async load({ lat, lon }, apikey) {
      const get = (steps) =>
        getJson(
          `https://data.hub.api.metoffice.gov.uk/sitespecific/v0/point/${steps}?latitude=${lat}&longitude=${lon}&excludeParameterMetadata=true`,
          { apikey },
        );
      return readMetOffice(await get('hourly'), await get('three-hourly'));
    },
  },
  {
    name: 'openweather',
    keyName: 'OPENWEATHER_KEY',
    async load({ lat, lon }, key) {
      return readOpenWeather(
        await getJson(
          `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${key}`,
        ),
      );
    },
  },
];

/** Whether a forecast from `fetched` (an ISO time, or nothing) is older than the last time a new one was wanted. */
export function isDue(fetched, now) {
  if (!fetched) return true;
  const hour = FETCH_HOURS.findLast((each) => each <= hourOf(ukTime(now)));
  const day = ukTime(hour === undefined ? now - DAY_MS : now).slice(0, 10);
  const wanted = `${day}T${String(hour ?? FETCH_HOURS.at(-1)).padStart(2, '0')}:00`;
  return ukTime(Date.parse(fetched)) < wanted;
}

async function loadEveryCourse(service, key) {
  const courses = {};
  for (const course of BUILT_IN) {
    const forecast = await service.load(course, key);
    if (!forecast.time.length) throw new Error('empty forecast');
    courses[course.name] = forecast;
  }
  return courses;
}

if (isMain(import.meta)) {
  const file = process.argv[2] || 'forecasts.json';
  const output = readJson(file, { sources: {} });
  for (const service of SERVICES) {
    const key = process.env[service.keyName]?.trim();
    if (!key) {
      console.log(service.name, 'has no key yet');
      continue;
    }
    if (!process.env.FORCE && !isDue(output.sources[service.name]?.fetched, Date.now())) {
      console.log(service.name, 'is already up to date');
      continue;
    }
    try {
      const courses = await loadEveryCourse(service, key);
      output.sources[service.name] = { fetched: new Date().toISOString(), courses };
      const lengths = Object.values(courses).map(({ time }) => `${time.length} hours to ${time.at(-1)}`);
      console.log(service.name, 'ok', lengths.join(', '));
    } catch (error) {
      // The last good forecast stays in the file. The app ignores it once it is a day old.
      console.log(service.name, 'failed:', error.message);
      process.exitCode = 1;
    }
  }
  if (Object.keys(output.sources).length) writeJson(file, output);
}
