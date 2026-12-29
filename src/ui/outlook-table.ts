import { verdict } from '../scoring.ts';
import { clock, dayName, duration } from '../time.ts';
import { capitalise, escapeHtml } from './html.ts';
import type { WindUnits } from './units.ts';
import type { Candidate, Option, OutlookRow } from '../types.ts';

/** A button that chooses a day. Clicks are handled in main.ts. */
export const dayButton = (day: string, chosen: string, today: string) =>
  `<button type="button" data-d="${escapeHtml(day)}" aria-pressed="${day === chosen}">${escapeHtml(dayName(day, today))}</button>`;

/** The first day with the best score a course has. */
function bestDay(table: OutlookRow[], column: number): string | undefined {
  const scored = table.flatMap(({ day, options }) => {
    const { round } = options[column];
    return round ? [{ day, score: round.score }] : [];
  });
  const top = Math.max(...scored.map(({ score }) => score));
  return scored.find(({ score }) => score === top)?.day;
}

function courseHeading(
  { course, driveMinutes }: Candidate,
  best: string | undefined,
  today: string,
  isFindingDrive: boolean,
): string {
  let drive = '';
  if (typeof driveMinutes === 'number') drive = `<span>${duration(driveMinutes)} drive</span>`;
  else if (isFindingDrive) drive = '<span>Finding drive time</span>';
  const bestLine = best ? `<span>Best: ${escapeHtml(dayName(best, today))}</span>` : '';
  return `<div><strong>${escapeHtml(course.name)}</strong>${drive}${bestLine}</div>`;
}

function cell({ round, why }: Option, isBest: boolean, units: WindUnits): string {
  if (!round) return `<div class="cell"><span>${escapeHtml(why)}</span></div>`;
  const { score, teeHour, wind, gust, temperature, rain, frost, confidence } = round;
  const rainText = rain < 0.1 ? 'dry' : `${rain.toFixed(1)} mm rain`;
  return [
    `<div class="cell${isBest && score >= 35 ? ' best' : ''}"><p><b>${score}</b> ${verdict(score)}</p>`,
    `<span>${clock(teeHour)} tee off</span>`,
    `<span><i>${units.number(wind)} ${units.label},</i> <i>gusts ${units.number(gust)}</i></span>`,
    `<span><i>${Math.round(temperature)}°C,</i> <i>${rainText}</i></span>`,
    frost.points ? `<span class="bad">${escapeHtml(frost.text)}</span>` : '',
    confidence ? `<span>${capitalise(confidence.level)} confidence</span>` : '',
    '</div>',
  ].join('');
}

interface OutlookView {
  chosen: string;
  today: string;
  isFindingDrive: boolean;
  units: WindUnits;
}

/** Every course on every day. table is the planner's outlook. */
export function outlookTable(table: OutlookRow[], { chosen, today, isFindingDrive, units }: OutlookView): string {
  const headings = table[0].options.map(({ candidate }, column) =>
    courseHeading(candidate, bestDay(table, column), today, isFindingDrive),
  );
  const rows = table.map(({ day, options, best }) => {
    const cells = options.map((option) => cell(option, option === best, units));
    return `<div class="row">${dayButton(day, chosen, today)}${cells.join('')}</div>`;
  });
  return `<div class="row heads"><span></span>${headings.join('')}</div>${rows.join('')}`;
}
