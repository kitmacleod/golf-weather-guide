// How good a round would be: 100, less points for everything that would spoil it.
// The points are a starting judgement and have not been checked against real rounds.
import { finite, interpolate, mean, quantile, type Scale, sum } from './numbers.ts';
import { hourOf } from './time.ts';
import type {
  ComparableForecast,
  Confidence,
  Course,
  Ensemble,
  Factor,
  Forecast,
  HourlyKey,
  HourlyWeather,
  MaxWind,
  MemberRainKey,
  MemberWindKey,
  MetForecast,
  RoundWeather,
  ScoredRound,
  Series,
  TextFactor,
} from './types.ts';

/** Points lost for average wind (mph), by the most wind the golfer is happy with. */
// prettier-ignore
const WIND_POINTS: Record<MaxWind, Scale> = {
  10: [[5, 0], [10, 12], [20, 38], [30, 65], [40, 90]],
  20: [[10, 0], [20, 15], [30, 45], [40, 75]],
  30: [[15, 0], [20, 5], [30, 28], [40, 65]],
};
/** Points lost for gusts, by mph above the wind the golfer is happy with. */
// prettier-ignore
const GUST_POINTS: Scale = [[0, 0], [10, 8], [20, 25], [30, 50], [40, 80]];
/** Points lost by average temperature, °C. */
// prettier-ignore
const TEMPERATURE_POINTS: Scale = [[-5, 35], [0, 22], [4, 12], [8, 4], [12, 0]];
/** Points lost by rain during the round, mm. */
// prettier-ignore
const RAIN_POINTS: Scale = [[0, 0], [0.5, 6], [2, 18], [5, 35], [10, 55]];
/** Points lost by rain still in the ground, mm. */
// prettier-ignore
const WET_GROUND_POINTS: Scale = [[2, 0], [5, 6], [10, 15], [20, 32], [30, 50]];

const SNOW_POINTS = 80;
const THUNDER_POINTS = 60;
const DARK_POINTS = 40;
const FOG_POINTS = 25;

/** Average wind (mph) at which a course is never rated better than tough. */
const VERY_TRICKY_WIND = 30;
const BEST_TOUGH_SCORE = 54;
/** Hours of daylight to keep after the round. */
const LIGHT_LEFT = 0.5;
/** Hours before sunrise when there is enough light to tee off. */
export const DAWN = 0.35;
/** Stops tiny rounding differences from ruling out a tee time that just fits. */
export const TOLERANCE = 1e-6;

const windCost = (wind: number, maxWind: MaxWind) => interpolate(wind, WIND_POINTS[maxWind]);
const gustCost = (gust: number, maxWind: number) => interpolate(gust - maxWind, GUST_POINTS);
const rainCost = (rain: number) => interpolate(rain, RAIN_POINTS);
const temperatureCost = (temperature: number) => interpolate(temperature, TEMPERATURE_POINTS);
const wetGroundCost = (rain: number) => interpolate(rain, WET_GROUND_POINTS);

/** Points lost for each thing. tests/page.test.ts checks the tables in methodology.html against these. */
export const COSTS = {
  wind: windCost,
  gust: (above: number) => gustCost(above, 0),
  temperature: temperatureCost,
  rain: rainCost,
  wet: wetGroundCost,
};

function toScore(costs: number[], wind: number): number {
  const score = Math.max(0, Math.round(100 - sum(costs)));
  return wind >= VERY_TRICKY_WIND ? Math.min(score, BEST_TOUGH_SCORE) : score;
}

export function windBand(mph: number): string {
  if (mph < 10) return 'light';
  if (mph < 20) return 'moderate';
  return mph < VERY_TRICKY_WIND ? 'strong' : 'very tricky';
}

export function verdict(score: number): string {
  if (score >= 75) return 'Good';
  if (score >= 55) return 'Playable';
  return score >= 35 ? 'Tough' : 'One to miss';
}

const dayIndex = (forecast: Forecast, day: string) => forecast.daily.time.indexOf(day);
export const sunrise = (forecast: Forecast, day: string) => hourOf(forecast.daily.sunrise[dayIndex(forecast, day)]);
export const sunset = (forecast: Forecast, day: string) => hourOf(forecast.daily.sunset[dayIndex(forecast, day)]);
export const lastTee = (forecast: Forecast, day: string, hours: number) => sunset(forecast, day) - LIGHT_LEFT - hours;

/** Ground temperature. If the model gives none, estimate it from air, cloud and wind. */
export function groundTemperature(hourly: HourlyWeather, i: number): number {
  const measured = hourly.soil_temperature_0cm?.[i];
  if (typeof measured === 'number') return measured;
  const isClearNight = !hourly.is_day[i] && Number(hourly.cloud_cover[i]) < 50 && Number(hourly.wind_speed_10m[i]) < 8;
  return Number(hourly.temperature_2m[i]) - (isClearNight ? 3 : 0);
}

/** What frost does to a round of whole `hours` from hour index `start`, from the 40 hours before it. */
export function frost(hourly: HourlyWeather, start: number, hours: number): ScoredRound['frost'] {
  const first = Math.max(0, start - 40);
  const ground: number[] = [];
  for (let i = first; i <= start + hours; i++) ground.push(groundTemperature(hourly, i));

  const teeOff = ground.length - 1 - hours;
  const before = ground.slice(0, teeOff + 1);
  const night = before.slice(-16);
  const isFrozen = ground[teeOff] <= 0;
  const frozenHours = before.filter((t) => t <= 0).length;
  const wasHard = before.filter((t) => t <= -2).length >= 5;
  const thawHours = before.slice(-24).filter((t) => t > 1).length;

  if (isFrozen && thawHours < 3 && frozenHours >= 18) return { points: 60, text: 'Ground frozen for a day or more' };
  if (isFrozen && wasHard) return { points: 45, text: 'Hard frost at tee off' };
  if (isFrozen) return { points: 28, text: 'Frost at tee off' };
  if (ground.slice(teeOff).some((t) => t <= 0)) return { points: 15, text: 'Frost forming during the round' };
  if (wasHard && thawHours < 12) return { points: 22, text: 'Hard frost, still thawing' };
  if (night.some((t) => t <= 0)) return { points: 6, text: 'Overnight frost, thawed' };
  if (Math.min(...night) <= 2) return { points: 0, text: 'Close to frost overnight' };
  return { points: 0, text: 'None' };
}

/** Reads one round's hours. Rain and gusts cover the hour before their timestamp, so they start an hour later. */
function roundReader<Key extends string>(series: Record<Key, Series>, start: number, hours: number) {
  const count = Math.ceil(hours); // the weather of a part hour counts in full
  return {
    during: (key: Key) => finite(series[key].slice(start, start + count + 1)),
    hourBefore: (key: Key) => finite(series[key].slice(start + 1, start + count + 1)),
    isComplete: (during: number[][], hourBefore: number[][]) =>
      during.every((values) => values.length === count + 1) && hourBefore.every((values) => values.length === count),
  };
}

/** Rain in the hours that end from `from` to `to` hours before tee-off. */
const rainBefore = (hourly: HourlyWeather, start: number, from: number, to: number) =>
  sum(finite(hourly.precipitation.slice(Math.max(0, start - from), Math.max(0, start - to))));

const rainText = (mm: number) => (mm < 0.1 ? 'Dry' : `${mm.toFixed(1)} mm`);

/**
 * Scores one round, or gives null when part of its forecast is missing.
 * start = index of the tee-off hour, hours = how long it takes (halves allowed), maxWind = 10, 20 or 30 mph.
 */
export function scoreRound(
  course: Course,
  forecast: Forecast,
  start: number,
  hours: number,
  maxWind: MaxWind,
): ScoredRound | null {
  const { hourly } = forecast;
  const { during, hourBefore, isComplete } = roundReader<HourlyKey>(hourly, start, hours);
  const winds = during('wind_speed_10m');
  const temperatures = during('temperature_2m');
  const gusts = hourBefore('wind_gusts_10m');
  const rains = hourBefore('precipitation');
  if (!isComplete([winds, temperatures], [gusts, rains])) return null;

  const wind = mean(winds);
  const gust = Math.max(...gusts);
  const temperature = mean(temperatures);
  const rain = sum(rains);
  const feelsLike = during('apparent_temperature');
  const lastDayRain = rainBefore(hourly, start, 23, -1);
  const dayBeforeRain = rainBefore(hourly, start, 47, 23);
  const twoDayRain = lastDayRain + dayBeforeRain;
  const groundFrost = frost(hourly, start, Math.ceil(hours));

  const factors: Factor[] = [
    { id: 'wind', label: 'Average wind', speed: wind, points: windCost(wind, maxWind) },
    { id: 'gust', label: 'Gusts', speed: gust, points: gustCost(gust, maxWind) },
    {
      id: 'temperature',
      label: 'Temperature',
      text:
        `${Math.round(temperature)}°C` + (feelsLike.length ? `, feels ${Math.round(Math.min(...feelsLike))}°C` : ''),
      points: temperatureCost(temperature),
    },
    { id: 'rain', label: 'Rain in the round', text: rainText(rain), points: rainCost(rain) },
    {
      id: 'wet',
      label: 'Rain beforehand',
      text: twoDayRain < 0.1 ? 'Dry' : `${lastDayRain.toFixed(1)} mm, ${twoDayRain.toFixed(1)} in 2 days`,
      points: wetGroundCost((lastDayRain + dayBeforeRain / 2) * course.drain),
    },
    { id: 'frost', label: 'Frost', text: groundFrost.text, points: groundFrost.points },
    ...hazards(forecast, start, hours, during),
  ];
  const score = toScore(
    factors.map((factor) => factor.points),
    wind,
  );
  return { course, start, score, factors, wind, gust, temperature, rain, frost: groundFrost };
}

/** Things that are usually absent, listed only when they apply. */
function hazards(forecast: Forecast, start: number, hours: number, during: (key: HourlyKey) => number[]): TextFactor[] {
  const found: TextFactor[] = [];
  const snow = Math.max(0, ...during('snow_depth'));
  const visibility = during('visibility');
  if (snow >= 0.01) {
    found.push({ id: 'snow', label: 'Snow', text: `${Math.round(snow * 100)} cm lying`, points: SNOW_POINTS });
  }
  if (during('weather_code').some((code) => code >= 95)) {
    found.push({ id: 'thunder', label: 'Thunder', text: 'Possible', points: THUNDER_POINTS });
  }
  if (visibility.length && Math.min(...visibility) < 300) {
    found.push({ id: 'fog', label: 'Fog', text: 'Thick at times', points: FOG_POINTS });
  }
  const daylight = daylightProblem(forecast, start, hours);
  if (daylight) found.push({ id: 'dark', label: 'Daylight', text: daylight, points: DARK_POINTS });
  return found;
}

function daylightProblem(forecast: Forecast, start: number, hours: number): string | null {
  const day = forecast.hourly.time[start].slice(0, 10);
  const teeOff = start % 24;
  if (teeOff + hours > sunset(forecast, day)) return 'Finishes after sunset';
  if (teeOff > lastTee(forecast, day, hours) + TOLERANCE) return 'Finishes too close to sunset';
  if (sunrise(forecast, day) - teeOff > DAWN) return 'Starts before sunrise';
  return null;
}

/**
 * How far the 51 versions of the forecast agree on this round: a likely range for score and wind,
 * and a level. The ensemble is coarser than the main forecast, so only its spread is used, centred on the main one.
 */
export function confidence(
  round: ScoredRound & { time: string },
  ensemble: Ensemble | undefined,
  hours: number,
  maxWind: MaxWind,
): Confidence | null {
  if (!ensemble) return null;
  const { hourly } = ensemble;
  const start = hourly.time.indexOf(round.time);
  if (start < 0) return null;

  const { during, hourBefore, isComplete } = roundReader<MemberWindKey | MemberRainKey>(hourly, start, hours);
  const gustRatio = round.wind > 1 ? round.gust / round.wind : 1.5;
  const winds: number[] = [];
  const costs: number[] = [];
  const isWind = (key: string): key is MemberWindKey => key.startsWith('wind_speed_10m');
  for (const windKey of Object.keys(hourly).filter(isWind)) {
    const rainKey: MemberRainKey = `precipitation${windKey.slice('wind_speed_10m'.length)}`;
    if (!hourly[rainKey]) continue;
    const memberWinds = during(windKey);
    const memberRains = hourBefore(rainKey);
    if (!isComplete([memberWinds], [memberRains])) continue;
    const wind = mean(memberWinds);
    winds.push(wind);
    costs.push(windCost(wind, maxWind) + gustCost(wind * gustRatio, maxWind) + rainCost(sum(memberRains)));
  }
  if (winds.length < 10) return null;

  const likelyChange = (values: number[]) => {
    const middle = quantile(values, 0.5);
    return [quantile(values, 0.1) - middle, quantile(values, 0.9) - middle];
  };
  const [leastCost, mostCost] = likelyChange(costs);
  const inRange = (score: number) => Math.round(Math.max(0, Math.min(100, score)));
  const windNear = (change: number) => Math.max(0, round.wind + change);
  const [leastWind, mostWind] = likelyChange(winds);
  const width = mostCost - leastCost;
  return {
    score: [inRange(round.score - mostCost), inRange(round.score - leastCost)],
    wind: [windNear(leastWind), windNear(mostWind)],
    level: width <= 12 ? 'high' : width <= 28 ? 'medium' : 'low',
  };
}

const COMPARED_FACTORS: Factor['id'][] = ['wind', 'gust', 'temperature', 'rain'];

/**
 * The same round scored on another service's wind, gusts, temperature and rain. Ground, frost and status stay
 * as they are. other = {time, temp, wind, gust, rain}, hourly in UK time and mph.
 */
export function compareRound(
  round: ScoredRound & { time: string },
  other: ComparableForecast | undefined,
  hours: number,
  maxWind: MaxWind,
): RoundWeather | null {
  if (!other) return null;
  const start = other.time.indexOf(round.time);
  if (start < 0) return null;
  const { during, hourBefore, isComplete } = roundReader<'wind' | 'temp' | 'gust' | 'rain'>(other, start, hours);
  const winds = during('wind');
  const temperatures = during('temp');
  const gusts = hourBefore('gust');
  const rains = hourBefore('rain');
  if (!isComplete([winds, temperatures], [gusts, rains])) return null;

  const wind = mean(winds);
  const gust = Math.max(...gusts);
  const temperature = mean(temperatures);
  const rain = sum(rains);
  const unchanged = round.factors.filter((factor) => !COMPARED_FACTORS.includes(factor.id));
  const costs = [
    ...unchanged.map((factor) => factor.points),
    windCost(wind, maxWind),
    gustCost(gust, maxWind),
    temperatureCost(temperature),
    rainCost(rain),
  ];
  return { wind, gust, temperature, rain, score: toScore(costs, wind) };
}

/** An Open-Meteo forecast in the shape compareRound takes. */
export const toComparable = ({ hourly }: MetForecast): ComparableForecast => ({
  time: hourly.time,
  temp: hourly.temperature_2m,
  wind: hourly.wind_speed_10m,
  gust: hourly.wind_gusts_10m,
  rain: hourly.precipitation,
});
