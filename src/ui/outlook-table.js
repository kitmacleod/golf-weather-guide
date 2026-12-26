import { verdict } from '../scoring.js';
import { clock, dayName, duration } from '../time.js';
import { capitalise, escapeHtml } from './html.js';

/** A button that chooses a day. Clicks are handled in page.js. */
export const dayButton = (day, chosen, today) =>
  `<button type="button" data-d="${escapeHtml(day)}" aria-pressed="${day === chosen}">${escapeHtml(dayName(day, today))}</button>`;

/** The first day with the best score a course has. */
function bestDay(table, column) {
  const scored = table.filter(({ options }) => options[column].round);
  const top = Math.max(...scored.map(({ options }) => options[column].round.score));
  return scored.find(({ options }) => options[column].round.score === top)?.day;
}

function courseHeading({ course, driveMinutes }, best, today, isFindingDrive) {
  let drive = '';
  if (Number.isFinite(driveMinutes)) drive = `<span>${duration(driveMinutes)} drive</span>`;
  else if (isFindingDrive) drive = '<span>Finding drive time</span>';
  const bestLine = best ? `<span>Best: ${escapeHtml(dayName(best, today))}</span>` : '';
  return `<div><strong>${escapeHtml(course.name)}</strong>${drive}${bestLine}</div>`;
}

function cell({ round, why }, isBest, units) {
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

/** Every course on every day. table is the planner's outlook. */
export function outlookTable(table, { chosen, today, isFindingDrive, units }) {
  const headings = table[0].options.map(({ candidate }, column) =>
    courseHeading(candidate, bestDay(table, column), today, isFindingDrive),
  );
  const rows = table.map(({ day, options, best }) => {
    const cells = options.map((option) => cell(option, option === best, units));
    return `<div class="row">${dayButton(day, chosen, today)}${cells.join('')}</div>`;
  });
  return `<div class="row heads"><span></span>${headings.join('')}</div>${rows.join('')}`;
}
