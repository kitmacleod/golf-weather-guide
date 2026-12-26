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

/**
 * The other weather services, for the comparison table.
 * feeds = what the scheduled job last wrote. met = the Met Office forecast through Open-Meteo, for courses it does not cover.
 */
function comparisonsFrom(feeds, met) {
  const direct = (name) => {
    const feed = feeds?.[name];
    const fetchedAt = Date.parse(feed?.fetched);
    const isRecent = Date.now() - fetchedAt < DAY_MS;
    return { fetchedAt, forecasts: state.courses.map((course) => (isRecent ? feed.courses[course.name] : undefined)) };
  };
  const metOffice = direct('metoffice');
  const metOfficeLate = {
    fetchedAt: met?.fetchedAt,
    forecasts: state.courses.map((_, i) =>
      !metOffice.forecasts[i] && met?.forecasts[i] ? toComparable(met.forecasts[i]) : undefined,
    ),
  };
  return [
    { source: 'metOffice', label: 'Met Office', ...metOffice },
    { source: 'metOfficeLate', label: 'Met Office*', ...metOfficeLate },
    { source: 'openWeather', label: 'OpenWeather', ...direct('openweather') },
  ].filter(({ forecasts }) => forecasts.some(Boolean));
}

/** Course notices, confidence and comparisons. The page works without any of them. */
async function loadExtras() {
  const optional = (promise) => promise.catch(() => null);
  const [notices, spread, met, feeds] = await Promise.all([
    optional(loadFeed('status')),
    optional(loadForecasts('spread', state.courses)),
    optional(loadForecasts('met', state.courses)),
    optional(loadFeed('feeds')),
  ]);
  if (notices) state.notices = state.courses.map((course) => notices[course.name]);
  if (spread) state.ensembles = spread.forecasts;
  state.comparisons = comparisonsFrom(feeds, met);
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
