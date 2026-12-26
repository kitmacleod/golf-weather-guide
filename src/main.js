// Starts the app: sets up the controls, then fetches the weather and draws the page.
import { forgetOtherCourses, KEEP_MS, loadFeed, loadForecasts } from './forecasts.js';
import { toComparable } from './scoring.js';
import { createState } from './state.js';
import { DAY_MS } from './time.js';
import { setUpCoursesPanel } from './ui/courses-panel.js';
import { creditsHtml } from './ui/credits.js';
import { $ } from './ui/html.js';
import { draw, drawForecastNote, drawNoForecast } from './ui/page.js';
import { setUpSettingsForm } from './ui/settings-form.js';
import { setUpTravelPanel } from './ui/travel-panel.js';

const state = createState();
const redraw = () => draw(state);

async function loadMainForecast() {
  try {
    const { forecasts, fetchedAt, error } = await loadForecasts('main', state.courses);
    Object.assign(state, { forecasts, fetchedAt });
    drawForecastNote(error, forecasts);
    redraw();
  } catch (error) {
    if (state.forecasts) drawForecastNote(error, state.forecasts);
    else drawNoForecast(error);
  }
}

/** The other weather services, for the comparison table. */
function comparisonsFrom(feeds, metForecasts) {
  const direct = (source) => {
    const feed = feeds?.[source];
    const isRecent = feed && Date.now() - Date.parse(feed.fetched) < DAY_MS;
    return state.courses.map((course) => (isRecent ? feed.courses[course.name] : undefined));
  };
  const metOffice = direct('metoffice');
  const metOfficeLate = state.courses.map((_, i) =>
    !metOffice[i] && metForecasts?.[i] ? toComparable(metForecasts[i]) : undefined,
  );
  return [
    { source: 'metOffice', label: 'Met Office', forecasts: metOffice },
    { source: 'metOfficeLate', label: 'Met Office*', forecasts: metOfficeLate },
    { source: 'openWeather', label: 'OpenWeather', forecasts: direct('openweather') },
  ].filter(({ forecasts }) => forecasts.some(Boolean));
}

/** Course notices, confidence and comparisons. The page works without any of them. */
async function loadExtras() {
  const optional = (promise) => promise.catch(() => null);
  const optionalForecasts = (name) => optional(loadForecasts(name, state.courses).then(({ forecasts }) => forecasts));
  const [notices, ensembles, metForecasts, feeds] = await Promise.all([
    optional(loadFeed('status')),
    optionalForecasts('spread'),
    optionalForecasts('met'),
    optional(loadFeed('feeds')),
  ]);
  if (notices) state.notices = state.courses.map((course) => notices[course.name]);
  if (ensembles) state.ensembles = ensembles;
  state.comparisons = comparisonsFrom(feeds, metForecasts);
  $('credit').innerHTML = creditsHtml(state.comparisons);
  redraw();
}

function load() {
  loadMainForecast();
  loadExtras();
}

function setUpDayButtons() {
  for (const id of ['days', 'grid']) {
    $(id).addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      state.day = button.dataset.d;
      redraw();
      $(id).querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
      if (id === 'grid') {
        const isCalm = matchMedia('(prefers-reduced-motion:reduce)').matches;
        scrollTo({ top: 0, behavior: isCalm ? 'auto' : 'smooth' });
      }
    });
  }
}

/** Fetches again when someone comes back to a page that has been open for a while. */
function refreshOnReturn() {
  let lastLoad = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - lastLoad <= KEEP_MS) return;
    lastLoad = Date.now();
    load();
  });
}

forgetOtherCourses(state.courses);
setUpSettingsForm(state, redraw);
setUpTravelPanel(state, redraw);
setUpCoursesPanel(state);
setUpDayButtons();
refreshOnReturn();
load();
