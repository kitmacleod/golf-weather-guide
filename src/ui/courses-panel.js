// "Choose or add courses". The page reloads to pick up a change; saved forecasts are reused.
import { addedCourse, BUILT_IN, MAX_ADDED } from '../courses.js';
import { findPlaces, findPostcode, isPostcode, PlaceError, tidyPostcode } from '../places.js';
import { canSave, saveSettings } from '../state.js';
import { leaveMessage, takeMessage } from '../storage.js';
import { $, escapeHtml } from './html.js';

const say = (text) => {
  $('found').textContent = text;
};
const round = (degrees) => Number(degrees.toFixed(4));
const listOrEmpty = (value) => (Array.isArray(value) ? value : []);

export function setUpCoursesPanel(state) {
  const { settings, courses } = state;
  const added = listOrEmpty(settings.own);
  const hidden = listOrEmpty(settings.hidden);

  function reloadWith(message) {
    saveSettings(state);
    if (!canSave()) {
      say('This browser is not letting the page save anything, so the change could not be kept.');
      return;
    }
    leaveMessage(message);
    location.reload();
  }

  function toggle({ name }) {
    const isHidden = hidden.includes(name);
    if (!isHidden && courses.length < 2) {
      say('Keep at least one course.');
      return;
    }
    settings.hidden = isHidden ? hidden.filter((each) => each !== name) : [...hidden, name];
    reloadWith(`${name} ${isHidden ? 'shown' : 'hidden'}.`);
  }

  function remove(course) {
    if (courses.length < 2) {
      say('Keep at least one course. Show another first.');
      return;
    }
    settings.own = added.filter((each) => each !== course);
    delete settings.trip?.minutes?.[course.name];
    reloadWith(`${course.name} removed.`);
  }

  function add(name, place, { lat, lon }) {
    settings.own = [...added, { name, place, lat: round(lat), lon: round(lon), links: $('ctype').value === 'links' }];
    delete settings.trip?.minutes?.[name];
    reloadWith(`${name} added.`);
  }

  function problemWith(name, place) {
    if (!name) return 'Enter the name of the course.';
    const isListed = [...BUILT_IN, ...added].some((course) => course.name.toLowerCase() === name.toLowerCase());
    if (isListed) return `${name} is already in the list.`;
    if (added.length >= MAX_ADDED) return `You can add up to ${MAX_ADDED} courses. Remove one first.`;
    if (!place) return "Enter the club's postcode or the nearest town or village.";
    return null;
  }

  async function search(name, query) {
    const postcode = tidyPostcode(query);
    if (isPostcode(postcode)) {
      const found = await findPostcode(postcode);
      add(name, found.area || postcode, found);
      return;
    }
    const places = await findPlaces(query);
    if (!places.length) {
      say("No UK place matched. Check the spelling or use the club's postcode.");
      return;
    }
    say('Which one is it?');
    $('hits').innerHTML = places
      .map(
        (place, i) =>
          `<button type="button" data-i="${i}">${escapeHtml(place.name)}, ${escapeHtml(place.area)}</button>`,
      )
      .join('');
    $('hits').onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const place = places[Number(button.dataset.i)];
      add(name, place.name, place);
    };
  }

  const rows = [
    ...BUILT_IN.map((course) => ({
      ...course,
      action: hidden.includes(course.name) ? 'Show' : 'Hide',
      run: () => toggle(course),
    })),
    ...added.map((course) => ({ ...addedCourse(course), action: 'Remove', run: () => remove(course) })),
  ];
  $('mineline').textContent = `${courses.length} course${courses.length > 1 ? 's' : ''} shown. Choose or add courses`;
  $('list').innerHTML = rows
    .map(
      ({ name, kind, action }, i) =>
        `<li><span>${escapeHtml(name)}<small>${escapeHtml(kind)}</small></span>` +
        `<button type="button" data-i="${i}" aria-label="${action} ${escapeHtml(name)}">${action}</button></li>`,
    )
    .join('');
  $('list').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) rows[Number(button.dataset.i)].run();
  });

  $('add').addEventListener('submit', (event) => {
    event.preventDefault();
    $('hits').innerHTML = '';
    const name = $('cname').value.trim();
    const query = $('cplace').value.trim();
    const problem = problemWith(name, query);
    if (problem) {
      say(problem);
      return;
    }
    say('Looking for that place.');
    search(name, query).catch((error) =>
      say(
        error instanceof PlaceError ? error.message : 'The place search could not be reached. Try again in a minute.',
      ),
    );
  });

  const message = takeMessage();
  if (message) {
    $('mine').open = true;
    say(message);
  }
}
