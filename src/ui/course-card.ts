import { feeOn } from '../courses.ts';
import { compareRound, lastTee, sunset, verdict } from '../scoring.ts';
import { clock, duration, ukStamp, weekday } from '../time.ts';
import { dayChart } from './day-chart.ts';
import { capitalise, escapeHtml, link } from './html.ts';
import type { WindUnits } from './units.ts';
import type {
  BuiltInCourse,
  Choices,
  Comparison,
  Confidence,
  Course,
  Factor,
  Notice,
  Option,
  Round,
  RoundWeather,
} from '../types.ts';

const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
/** Hours to be at the club before the tee time. */
const ARRIVE_EARLY = 0.5;

const checkedAt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function statusLine(course: BuiltInCourse, notice?: Notice): string {
  if (notice?.text && notice.checked && course.statusPage) {
    const when = checkedAt.format(new Date(notice.checked));
    return `Club notice: ${escapeHtml(notice.text)} (${link(course.statusPage, `read ${when}`)})`;
  }
  if (course.statusPage) return link(course.statusPage, 'Check the course status');
  return 'No course status published. Ring to check.';
}

function feeLine(course: BuiltInCourse, notice: Notice | undefined, day: string): string {
  const fee = feeOn(course, day);
  if (!fee) return 'Visitor green fee: ask the club.';
  return [
    `Visitor green fee: ${fee.about ? 'about ' : ''}£${fee.pounds}${fee.other ? ` (${escapeHtml(fee.other)})` : ''}.`,
    fee.about && "Not from the club's own page, so ask.",
    notice?.feesChanged && 'The club has changed its fees page since this was checked.',
    course.feesPage && link(course.feesPage, 'Fees page'),
  ]
    .filter(Boolean)
    .join(' ');
}

function clubInfo({ candidate, course, round }: Option, day: string): string {
  const { notice, isMember, driveMinutes } = candidate;
  const lines: string[] = [];
  if (round && typeof driveMinutes === 'number') {
    const leave = clock(Math.max(0, round.teeHour - ARRIVE_EARLY - driveMinutes / 60));
    lines.push(`${duration(driveMinutes)} drive. Leave by ${leave} to arrive half an hour early.`);
  }
  if (course.isAdded) {
    lines.push('You added this course. Check its status, visitor times and fees with the club.');
  } else {
    lines.push(statusLine(course, notice));
    if (!isMember) {
      lines.push(feeLine(course, notice, day));
      const visitorsFrom = course.visitors[weekday(day)];
      if (visitorsFrom) lines.push(`Visitors tee off from ${clock(visitorsFrom)} on ${WEEKDAYS[weekday(day)]}.`);
    }
    lines.push(`Phone: ${link(`tel:${course.phone.replaceAll(' ', '')}`, course.phone)}`);
  }
  return `<ul class="info">${lines.map((line) => `<li>${line}</li>`).join('')}</ul>`;
}

function comparisonTable(
  round: Round,
  comparisons: Comparison[],
  { hours, maxWind }: Choices,
  units: WindUnits,
): string {
  const row = (label: string, { wind, gust, temperature, rain, score }: RoundWeather) =>
    `<tr><th scope="row">${escapeHtml(label)}</th><td>${units.number(wind)}</td><td>${units.number(gust)}</td>` +
    `<td>${Math.round(temperature)}°</td><td>${rain < 0.1 ? 'dry' : rain.toFixed(1)}</td><td><b>${score}</b></td></tr>`;
  const others = comparisons.flatMap(({ label, fetchedAt, forecast }) => {
    const result = compareRound(round, forecast, hours, maxWind);
    return result ? [{ label, fetchedAt, result }] : [];
  });
  if (!others.length) return '';

  const fetched = others.map(({ label, fetchedAt }) => `${label} ${ukStamp(fetchedAt)}`).join(', ');
  const headings = ['Source', 'Wind', 'Gusts', 'Temp', 'Rain', 'Score'];
  return (
    '<h3>How the forecasts compare</h3><table class="cmp">' +
    `<thead><tr>${headings.map((heading) => `<th scope="col">${heading}</th>`).join('')}</tr></thead>` +
    `<tbody>${row('Open-Meteo', round)}${others.map(({ label, result }) => row(label, result)).join('')}</tbody></table>` +
    `<p class="key">Wind and gusts in ${units.label}, rain in mm during the round. The app's advice uses Open-Meteo. Fetched: ${escapeHtml(fetched)}.</p>`
  );
}

function factorRow(factor: Factor, units: WindUnits): string {
  const text = 'text' in factor ? factor.text : units[factor.id === 'wind' ? 'average' : 'gust'](factor.speed);
  const points = Math.round(factor.points);
  return (
    `<div class="${factor.points >= 15 ? 'hit' : ''}"><dt>${escapeHtml(factor.label)}</dt>` +
    `<dd>${escapeHtml(text)}</dd><dd>${points ? `−${points}` : '0'}</dd></div>`
  );
}

function confidenceLine(confidence: Confidence | null, units: WindUnits): string {
  if (!confidence) return '';
  const { level, score, wind } = confidence;
  return (
    `<p class="key">${capitalise(level)} confidence: likely score ${score[0]} to ${score[1]}, ` +
    `average wind ${units.number(wind[0])} to ${units.number(wind[1])} ${units.label}.</p>`
  );
}

const heading = ({ name, kind }: Course) => `<h2>${escapeHtml(name)}</h2><p class="kind">${escapeHtml(kind)}</p>`;

/** A course in full for one day: its best round, or why there is none. */
export function courseCard(option: Option, day: string, choices: Choices, units: WindUnits): string {
  const { course } = option;
  if (!option.round) {
    return `<section class="c">${heading(course)}<p class="v"><span class="bad">${escapeHtml(option.why)}</span></p>${clubInfo(option, day)}</section>`;
  }
  const { round, candidate } = option;
  const { forecast, comparisons = [] } = candidate;
  const tone = round.score >= 75 ? 'good' : round.score < 35 ? 'bad' : '';
  return `<section class="c">${heading(course)}
    <p class="v"><b>${round.score}</b><span class="${tone}">${verdict(round.score)} at ${clock(round.teeHour)}</span></p>
    <p class="key">Tee off by ${clock(lastTee(forecast, day, choices.hours))} to finish half an hour before sunset at ${clock(sunset(forecast, day))}.</p>
    ${confidenceLine(round.confidence, units)}
    <dl>${round.factors.map((factor) => factorRow(factor, units)).join('')}</dl>
    ${comparisonTable(round, comparisons, choices, units)}
    ${clubInfo(option, day)}
    <h3>The day before and the day</h3>${dayChart(round, forecast.hourly, choices.hours)}<p class="key">Blue bars are rain, the line is gusts, red marks frozen ground and yellow is your round.</p></section>`;
}
