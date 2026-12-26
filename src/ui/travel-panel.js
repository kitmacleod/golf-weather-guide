// "Membership and travel": where someone is a member, and the drive to each course.
import { driveMinutes, findPostcode, isPostcode, PlaceError, tidyPostcode } from '../places.js';
import { driveTo, isMember, saveSettings } from '../state.js';
import { duration } from '../time.js';
import { $, escapeHtml } from './html.js';

const shortName = (course) => course.name.split(',')[0];
const say = (text) => {
  $('trip').textContent = text;
};

/** The line shown while the panel is closed. */
export function drawTravelSummary(state) {
  const { trip } = state.settings;
  const clubs = state.courses.filter((course) => !course.isAdded);
  const joined = clubs.filter((course) => isMember(state, course)).map(shortName);

  let membership = 'Visitor at every club';
  if (!clubs.length) membership = 'Travel';
  else if (joined.length === clubs.length) membership = `Member at ${clubs.length > 1 ? 'every club' : joined[0]}`;
  else if (joined.length) membership = `Member at ${joined.join(' and ')}`;

  const start = trip ? `driving from ${trip.postcode || 'your location'}` : 'no starting point set';
  $('youline').textContent = `${membership}, ${start}`;
  $('forget').hidden = !trip;
}

function setUpMembership(state, redraw) {
  const box = (course, i) =>
    `<label><input type="checkbox" id="member${i}"${isMember(state, course) ? ' checked' : ''}>${escapeHtml(course.name)}</label>`;
  $('member').innerHTML = state.courses.map((course, i) => (course.isAdded ? '' : box(course, i))).join('');
  $('member').closest('fieldset').hidden = state.courses.every((course) => course.isAdded);
  state.courses.forEach((course, i) => {
    $(`member${i}`)?.addEventListener('change', (event) => {
      state.settings.member[course.name] = event.target.checked;
      saveSettings(state);
      redraw();
    });
  });
}

function setUpDrive(state, redraw) {
  const { settings, courses } = state;

  function setTrip(trip) {
    if (trip) settings.trip = trip;
    else delete settings.trip;
    saveSettings(state);
    redraw();
  }

  async function workOutDrive(start, postcode) {
    const minutes = await driveMinutes(start, courses).catch((error) => {
      if (error instanceof PlaceError) setTrip(null);
      throw error;
    });
    setTrip({ postcode, minutes: Object.fromEntries(courses.map((course, i) => [course.name, minutes[i]])) });
    const drives = courses.map((course) => {
      const drive = driveTo(state, course);
      return `${shortName(course)} ${Number.isFinite(drive) ? duration(drive) : 'no route'}`;
    });
    say(`${drives.join(', ')}.`);
  }

  async function workOutFromPostcode(postcode) {
    const start = await findPostcode(postcode);
    $('postcode').value = postcode;
    // Kept before the drive is known, so a slow or failed answer does not lose the postcode.
    settings.trip = { postcode, minutes: settings.trip?.postcode === postcode ? settings.trip.minutes : {} };
    saveSettings(state);
    await workOutDrive(start, postcode);
  }

  const explain = (error) =>
    say(
      error instanceof PlaceError
        ? error.message
        : 'The drive could not be worked out just now. Try again in a minute.',
    );

  $('postcode').value = settings.trip?.postcode || '';
  $('start').addEventListener('submit', (event) => {
    event.preventDefault();
    $('postcode').blur();
    const postcode = tidyPostcode($('postcode').value);
    if (!isPostcode(postcode)) {
      say('Enter a full UK postcode, such as AB10 1AB.');
      return;
    }
    say('Working out the drive.');
    workOutFromPostcode(postcode).catch(explain);
  });

  $('here').addEventListener('click', () => {
    if (!navigator.geolocation) {
      say('This browser cannot share your location. Enter a postcode instead.');
      return;
    }
    say('Finding your location.');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        workOutDrive({ lat: coords.latitude, lon: coords.longitude }, '')
          .then(() => {
            $('postcode').value = '';
          })
          .catch(explain),
      () => say('Your location was not shared. Enter a postcode instead.'),
      { timeout: 15000, maximumAge: 6e5 },
    );
  });

  $('forget').addEventListener('click', () => {
    $('postcode').value = '';
    say('Starting point removed.');
    setTrip(null);
  });

  // A course added since the drive was worked out has no drive time yet.
  const { trip } = settings;
  if (!trip || courses.every((course) => driveTo(state, course) !== undefined)) return;
  if (!trip.postcode) {
    say('Press "Use my location" again to add the drive to your new course.');
    return;
  }
  state.isFindingDrive = true;
  workOutFromPostcode(trip.postcode)
    .then(() => say(''), explain)
    .finally(() => {
      state.isFindingDrive = false;
      redraw();
    });
}

export function setUpTravelPanel(state, redraw) {
  setUpMembership(state, redraw);
  setUpDrive(state, redraw);
}
