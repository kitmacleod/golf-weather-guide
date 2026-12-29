import { windBand } from '../scoring.ts';

const KMH_PER_MPH = 1.609344;

export type WindUnits = ReturnType<typeof windUnits>;

/** Shows wind in the unit the golfer chose: 'mph' or 'kmh'. */
export function windUnits(unit: string) {
  const isKmh = unit === 'kmh';
  const label = isKmh ? 'km/h' : 'mph';
  const number = (mph: number) => Math.round(isKmh ? mph * KMH_PER_MPH : mph);
  return {
    label,
    number,
    average: (mph: number) => `${number(mph)} ${label}, ${windBand(mph)}`,
    gust: (mph: number) => `up to ${number(mph)} ${label}`,
  };
}
