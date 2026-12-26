// Draws the page from the state.
import { outlook, ranked, reason } from '../planner.js';
import { candidates, choices } from '../state.js';
import { clock, dayName, ukNow } from '../time.js';
import { courseCard } from './course-card.js';
import { $ } from './html.js';
import { mapSvg } from './map.js';
import { dayButton, outlookTable } from './outlook-table.js';
import { drawTravelSummary } from './travel-panel.js';
import { windUnits } from './units.js';

const DAYS_SHOWN = 6;
const BAD_SCORE = 35;

const fetchedTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function setHeadline(headline, why) {
  $('head').textContent = headline;
  $('why').textContent = why;
}

function drawHeadline(best, shut, dayText) {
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

export function draw(state) {
  drawTravelSummary(state);
  if (!state.forecasts) return;
  $('stamp').textContent = `Forecast fetched ${fetchedTime.format(new Date(state.fetchedAt))}.`;

  const units = windUnits(state.settings.unit);
  for (const option of $('max').options) {
    option.textContent = `Up to ${units.number(Number(option.value))} ${units.label}`;
  }

  const now = ukNow();
  const today = now.slice(0, 10);
  const days = state.forecasts
    .find(Boolean)
    .daily.time.filter((day) => day >= today)
    .slice(0, DAYS_SHOWN);
  if (!days.length) {
    setHeadline('This forecast is out of date', 'Connect to the internet and reload the page.');
    return;
  }

  const golfer = choices(state);
  const table = outlook(candidates(state), days, golfer, now);
  if (!days.includes(state.day)) state.day = (table.find((row) => row.best) || table[0]).day;
  const { day } = state;
  const { options } = table.find((row) => row.day === day);
  const playable = ranked(options);
  const rounds = playable.map((option) => option.round);
  const shut = options.filter((option) => !option.round);

  $('days').innerHTML = days.map((each) => dayButton(each, day, today)).join('');
  drawHeadline(rounds, shut, dayName(day, today));
  $('map').innerHTML = mapSvg(
    rounds,
    shut.map((option) => option.course),
  );
  $('grid').style.setProperty('--n', state.courses.length);
  $('grid').className = state.courses.length > 3 ? 'many' : '';
  $('grid').innerHTML = outlookTable(table, { chosen: day, today, isFindingDrive: state.isFindingDrive, units });
  $('courses').innerHTML = [...playable, ...shut].map((option) => courseCard(option, day, golfer, units)).join('');
}

/** Says why there is nothing to show, when no forecast could be fetched and none was saved. */
export function drawNoForecast(error) {
  setHeadline(
    'No forecast yet',
    isLimitError(error)
      ? 'The free weather service has had too many requests from your network. Try again later, or switch between wifi and mobile data and reload.'
      : 'The weather service could not be reached. Check your connection and reload the page.',
  );
}

/** Says when some or all of what is shown is not the latest. */
export function drawForecastNote(error, forecasts) {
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

const isLimitError = (error) => /limit exceeded/i.test(error.message);
