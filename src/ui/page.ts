// Draws the page from the state.
import { outlook, ranked, reason } from '../planner.ts';
import { candidates, choices } from '../state.ts';
import { clock, dayName, ukNow, ukStamp } from '../time.ts';
import { courseCard } from './course-card.ts';
import { dayPicker } from './day-tiles.ts';
import { $ } from './html.ts';
import { mapSvg } from './map.ts';
import { outlookTable } from './outlook-table.ts';
import { drawTravelSummary } from './travel-panel.ts';
import { windUnits } from './units.ts';
import type { Forecast, Round, ShutOption, State } from '../types.ts';

const DAYS_SHOWN = 6;
const BAD_SCORE = 35;

function setHeadline(headline: string, why: string): void {
  $('head').textContent = headline;
  $('why').textContent = why;
}

function drawHeadline(best: Round[], shut: ShutOption[], dayText: string): void {
  if (!best.length) {
    const reasons = new Set(shut.map((option) => option.why));
    const why =
      reasons.size === 1
        ? shut[0].why
        : shut.map((option) => `${option.course.name}: ${option.why.toLowerCase()}`).join('. ');
    setHeadline(`${dayText}: no round fits`, `${why}. Try another day, tee time or round length.`);
    return;
  }
  const { course, score, teeHour } = best[0];
  const time = clock(teeHour);
  if (score < BAD_SCORE) {
    setHeadline(`${dayText} is one to miss`, `${course.name} at ${time} is the least bad, with a score of ${score}.`);
  } else {
    setHeadline(
      `${dayText}: ${course.name}, tee off at ${time}`,
      best.length > 1 ? reason(best) : 'It is the only course with a round that fits.',
    );
  }
}

export function draw(state: State): void {
  drawTravelSummary(state);
  const forecast = state.forecasts?.find(Boolean);
  if (!forecast) return;
  $('updated').textContent = `Last weather forecast ${ukStamp(state.fetchedAt)}`;

  const units = windUnits(state.settings.unit);
  for (const option of $<HTMLSelectElement>('max').options) {
    option.textContent = `Up to ${units.number(Number(option.value))} ${units.label}`;
  }

  const now = ukNow();
  const today = now.slice(0, 10);
  const days = forecast.daily.time.filter((each) => each >= today).slice(0, DAYS_SHOWN);
  if (!days.length) {
    setHeadline('This forecast is out of date', 'Connect to the internet and reload the page.');
    return;
  }

  const golfer = choices(state);
  const table = outlook(candidates(state), days, golfer, now);
  const { day, options } = table.find((row) => row.day === state.day) || table.find((row) => row.best) || table[0];
  state.day = day;
  const playable = ranked(options);
  const rounds = playable.map((option) => option.round);
  const shut = options.filter((option): option is ShutOption => !option.round);

  $('days').innerHTML = dayPicker(table, day, today, units);
  drawHeadline(rounds, shut, dayName(day, today));
  $('map').innerHTML = mapSvg(
    rounds,
    shut.map((option) => option.course),
  );
  $('grid').style.setProperty('--n', String(state.courses.length));
  $('grid').className = state.courses.length > 3 ? 'many' : '';
  $('grid').innerHTML = outlookTable(table, { chosen: day, today, isFindingDrive: state.isFindingDrive, units });
  $('courses').innerHTML = [...playable, ...shut].map((option) => courseCard(option, day, golfer, units)).join('');
}

/** Says why there is nothing to show, when no forecast could be fetched and none was saved. */
export function drawNoForecast(error: Error): void {
  setHeadline(
    'No forecast yet',
    isLimitError(error)
      ? 'The free weather service has had too many requests from your network. Try again later, or switch between wifi and mobile data and reload.'
      : 'The weather service could not be reached. Check your connection and reload the page.',
  );
}

/** Says when some or all of what is shown is not the latest. */
export function drawForecastNote(error: Error | null, forecasts: (Forecast | undefined)[]): void {
  let note = '';
  if (error && forecasts.every(Boolean)) {
    note = 'Could not get a new forecast, so this is the last one saved.';
  } else if (error) {
    note = isLimitError(error)
      ? 'The weather service has reached its limit for your network, so some courses have no forecast yet.'
      : 'Could not get a forecast for every course. Reload to try again.';
  }
  $('note').textContent = note;
}

const isLimitError = (error: Error) => /limit exceeded/i.test(error.message);
