// Starts the app: sets up the controls, then fetches the weather and draws the page.
import { forgetOtherCourses, KEEP_MS, loadFeed, loadForecasts } from './forecasts.ts';
import { toComparable } from './scoring.ts';
import { createState } from './state.ts';
import { DAY_MS } from './time.ts';
import { setUpCoursesPanel } from './ui/courses-panel.ts';
import { creditsHtml } from './ui/credits.ts';
import { $, clickedButton } from './ui/html.ts';
import { draw, drawForecastNote, drawNoForecast } from './ui/page.ts';
import { setUpSettingsForm } from './ui/settings-form.ts';
import { setUpTravelPanel } from './ui/travel-panel.ts';
import type { Feed, MetForecast, ServiceForecasts } from './types.ts';

const state = createState();
const redraw = () => draw(state);

async function loadMainForecast() {
  try {
    const { forecasts, fetchedAt, error } = await loadForecasts('main', state.courses);
    Object.assign(state, { forecasts, fetchedAt });
    drawForecastNote(error, forecasts);
    redraw();
  } catch (e) {
    const error = e as Error;
    if (state.forecasts) drawForecastNote(error, state.forecasts);
    else drawNoForecast(error);
  }
}

/**
 * The other weather services, for the comparison table.
 * feeds = what the scheduled job last wrote. met = the Met Office forecast through Open-Meteo, for courses it does not cover.
 */
function comparisonsFrom(
  feeds: Record<string, Feed> | null,
  met: { forecasts: (MetForecast | undefined)[]; fetchedAt: number } | null,
): ServiceForecasts[] {
  const direct = (name: string) => {
    const feed = feeds?.[name];
    const fetchedAt = feed ? Date.parse(feed.fetched) : 0;
    const recent = Date.now() - fetchedAt < DAY_MS ? feed : undefined;
    return { fetchedAt, forecasts: state.courses.map((course) => recent?.courses[course.name]) };
  };
  const metOffice = direct('metoffice');
  const metOfficeLate = {
    fetchedAt: met?.fetchedAt ?? 0,
    forecasts: state.courses.map((_, i) => {
      const forecast = met?.forecasts[i];
      return forecast && !metOffice.forecasts[i] ? toComparable(forecast) : undefined;
    }),
  };
  const services: ServiceForecasts[] = [
    { source: 'metOffice', label: 'Met Office', ...metOffice },
    { source: 'metOfficeLate', label: 'Met Office*', ...metOfficeLate },
    { source: 'openWeather', label: 'OpenWeather', ...direct('openweather') },
  ];
  return services.filter(({ forecasts }) => forecasts.some(Boolean));
}

/** Course notices, confidence and comparisons. The page works without any of them. */
async function loadExtras() {
  const optional = <T>(promise: Promise<T>) => promise.catch(() => null);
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
      const button = clickedButton(event);
      if (!button) return;
      state.day = button.dataset.d ?? null;
      redraw();
      $(id).querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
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
