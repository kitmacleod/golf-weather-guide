export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
export const mean = (values: number[]) => sum(values) / values.length;
export const finite = (values: (number | null)[]) => values.filter((value): value is number => Number.isFinite(value));

/** [value, points] pairs in order of value. */
export type Scale = [number, number][];

/** Straight-line interpolation through [value, points] pairs, level beyond both ends. */
export function interpolate(value: number, pairs: Scale): number {
  if (value <= pairs[0][0]) return pairs[0][1];
  for (let i = 1; i < pairs.length; i++) {
    const [x0, y0] = pairs[i - 1];
    const [x1, y1] = pairs[i];
    if (value <= x1) return y0 + ((y1 - y0) * (value - x0)) / (x1 - x0);
  }
  return pairs[pairs.length - 1][1];
}

/** The value a share of the way (0 to 1) through the sorted values. */
export function quantile(values: number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * share;
  const below = Math.floor(position);
  const above = Math.min(below + 1, sorted.length - 1);
  return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
}
