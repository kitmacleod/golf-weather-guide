import { groundTemperature } from '../scoring.ts';
import type { HourlyWeather, Round } from '../types.ts';

const WIDTH = 360;
const HEIGHT = 150;
const BASE = 118;
const TOP = 14;
const PLOT = 96;
const HOURS = 48;
const MOST_RAIN = 5; // mm an hour
const MOST_GUST = 60; // mph

const x = (hour: number) => (hour / HOURS) * WIDTH;
const barHeight = (value: number, most: number) => (Math.min(value, most) / most) * PLOT;

/** Rain, gusts and frozen ground for the day before and the day of play. */
export function dayChart(round: Round, hourly: HourlyWeather, hours: number): string {
  const first = Math.max(0, round.midnight - 24);
  const indexes = Array.from({ length: HOURS }, (_, i) => first + i);

  const rain = indexes.map((index, i) => {
    const height = barHeight(hourly.precipitation[index] || 0, MOST_RAIN);
    if (!height) return '';
    return `<rect x="${x(i - 1) + 0.5}" y="${BASE - height}" width="${WIDTH / HOURS - 1}" height="${height}" fill="var(--rain)"/>`;
  });
  const frozen = indexes.map((index, i) =>
    groundTemperature(hourly, index) <= 0
      ? `<rect x="${x(i)}" y="${BASE + 2}" width="${WIDTH / HOURS + 0.3}" height="6" fill="var(--flag)"/>`
      : '',
  );
  const gusts = indexes.map((index, i) => {
    const y = BASE - barHeight(hourly.wind_gusts_10m[index] || 0, MOST_GUST);
    return `${x(i).toFixed(1)},${y.toFixed(1)}`;
  });

  return [
    `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" role="img" aria-label="Rain, gusts and frost for the day before and the day of play">`,
    `<rect x="${x(round.start - first)}" y="${TOP}" width="${x(hours)}" height="${BASE - TOP}" fill="var(--gorse)" opacity=".55"/>`,
    ...rain,
    `<polyline points="${gusts.join(' ')}" fill="none" stroke="var(--ink)" stroke-width="2"/>`,
    `<path d="M0 ${BASE}H${WIDTH}M${WIDTH / 2} ${TOP}V${BASE + 8}" stroke="var(--soft)" fill="none"/>`,
    ...frozen,
    `<text x="0" y="${HEIGHT - 5}">Day before</text>`,
    `<text x="${WIDTH / 2 + 4}" y="${HEIGHT - 5}">Day of play</text>`,
    '</svg>',
  ].join('');
}
