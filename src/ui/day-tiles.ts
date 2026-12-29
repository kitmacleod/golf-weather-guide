import { shortName } from '../courses.ts';
import { clock, dayName } from '../time.ts';
import { capitalise, escapeHtml } from './html.ts';
import { dayButton } from './outlook-table.ts';
import type { Factor, OutlookRow, Round } from '../types.ts';
import type { WindUnits } from './units.ts';

const TILES = 3;
/** Frost that has thawed before the round costs less than this, and is left out. */
const FROST_POINTS = 15;
const WARNINGS: Factor['id'][] = ['frost', 'snow', 'thunder', 'fog'];

const warnings = ({ factors }: Round) =>
  factors
    .filter(({ id, points }) => WARNINGS.includes(id) && points >= FROST_POINTS)
    .map(({ label }) => label.toLowerCase());

const rainText = (mm: number) => (mm < 0.1 ? 'Dry' : `Rain ${mm < 1 ? 'under 1' : Math.round(mm)} mm`);

function conditions(round: Round, units: WindUnits): string {
  const lines = [
    `Tee off ${clock(round.teeHour)}`,
    `Wind ${units.number(round.wind)} ${units.label}`,
    `Gusts ${units.number(round.gust)}`,
    rainText(round.rain),
    `${Math.round(round.temperature)}°C`,
  ];
  const warning = warnings(round).join(', ');
  return (
    `<span class="score">${round.score}<small>/100</small></span> <strong>${escapeHtml(shortName(round.course))}</strong> ` +
    lines.map((line) => `<span>${line}</span>`).join(' ') +
    (warning ? ` <strong>${capitalise(warning)}</strong>` : '')
  );
}

function tile({ day, best }: OutlookRow, chosen: string, today: string, units: WindUnits): string {
  return (
    `<button type="button" class="tile" data-d="${escapeHtml(day)}" aria-pressed="${day === chosen}">` +
    `<strong>${escapeHtml(dayName(day, today))}</strong> ` +
    `${best ? conditions(best.round, units) : '<span>No round fits</span>'}</button>`
  );
}

/** Buttons that choose a day. The first three also sum up the best round that day. */
export function dayPicker(table: OutlookRow[], chosen: string, today: string, units: WindUnits): string {
  const later = table.slice(TILES).map(({ day }) => dayButton(day, chosen, today));
  return (
    table
      .slice(0, TILES)
      .map((row) => tile(row, chosen, today, units))
      .join('') + (later.length ? `<div class="later">${later.join('')}</div>` : '')
  );
}
