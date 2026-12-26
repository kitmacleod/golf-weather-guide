import { windBand } from '../scoring.js';

const KMH_PER_MPH = 1.609344;

/** Shows wind in the unit the golfer chose: 'mph' or 'kmh'. */
export function windUnits(unit) {
  const isKmh = unit === 'kmh';
  const label = isKmh ? 'km/h' : 'mph';
  const number = (mph) => Math.round(isKmh ? mph * KMH_PER_MPH : mph);
  return {
    label,
    number,
    average: (mph) => `${number(mph)} ${label}, ${windBand(mph)}`,
    gust: (mph) => `up to ${number(mph)} ${label}`,
  };
}
