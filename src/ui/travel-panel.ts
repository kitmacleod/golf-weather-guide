// "Membership and travel": where someone is a member, and the drive to each course.
import { driveMinutes, findPostcode, isPostcode, PlaceError, tidyPostcode } from '../places.ts';
import { driveTo, isMember, saveSettings } from '../state.ts';
import { duration } from '../time.ts';
import { $, escapeHtml } from './html.ts';
import type { Course, Position, State, Trip } from '../types.ts';

const shortName = (course: Course) => course.name.split(',')[0];
const say = (text: string) => {
  $('trip').textContent = text;
};

/** The line shown while the panel is closed. */
export function drawTravelSummary(state: State): void {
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

function setUpMembership(state: State, redraw: () => void): void {
  const box = (course: Course, i: number) =>
    `<label><input type="checkbox" id="member${i}"${isMember(state, course) ? ' checked' : ''}>${escapeHtml(course.name)}</label>`;
  $('member').innerHTML = state.courses.map((course, i) => (course.isAdded ? '' : box(course, i))).join('');
  const fieldset = $('member').closest('fieldset');
  if (fieldset) fieldset.hidden = state.courses.every((course) => course.isAdded);
  state.courses.forEach((course, i) => {
    const input = document.getElementById(`member${i}`) as HTMLInputElement | null;
    input?.addEventListener('change', () => {
      state.settings.member[course.name] = input.checked;
      saveSettings(state);
      redraw();
    });
  });
}

function setUpDrive(state: State, redraw: () => void): void {
  const { settings, courses } = state;

  function setTrip(newTrip: Trip | null): void {
    if (newTrip) settings.trip = newTrip;
    else delete settings.trip;
    saveSettings(state);
    redraw();
  }

  async function workOutDrive(start: Position, postcode: string): Promise<void> {
    const minutes = await driveMinutes(start, courses).catch((error: unknown) => {
      if (error instanceof PlaceError) setTrip(null);
      throw error;
    });
    setTrip({ postcode, minutes: Object.fromEntries(courses.map((course, i) => [course.name, minutes[i]])) });
    const drives = courses.map((course) => {
      const drive = driveTo(state, course);
      return `${shortName(course)} ${typeof drive === 'number' ? duration(drive) : 'no route'}`;
    });
    say(`${drives.join(', ')}.`);
  }

  async function workOutFromPostcode(postcode: string): Promise<void> {
    const start = await findPostcode(postcode);
    $<HTMLInputElement>('postcode').value = postcode;
    // Kept before the drive is known, so a slow or failed answer does not lose the postcode.
    settings.trip = { postcode, minutes: settings.trip?.postcode === postcode ? settings.trip.minutes : {} };
    saveSettings(state);
    await workOutDrive(start, postcode);
  }

  const explain = (error: unknown) =>
    say(
      error instanceof PlaceError
        ? error.message
        : 'The drive could not be worked out just now. Try again in a minute.',
    );

  $<HTMLInputElement>('postcode').value = settings.trip?.postcode || '';
  $('start').addEventListener('submit', (event) => {
    event.preventDefault();
    $<HTMLInputElement>('postcode').blur();
    const postcode = tidyPostcode($<HTMLInputElement>('postcode').value);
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
            $<HTMLInputElement>('postcode').value = '';
          })
          .catch(explain),
      () => say('Your location was not shared. Enter a postcode instead.'),
      { timeout: 15000, maximumAge: 6e5 },
    );
  });

  $('forget').addEventListener('click', () => {
    $<HTMLInputElement>('postcode').value = '';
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

export function setUpTravelPanel(state: State, redraw: () => void): void {
  setUpMembership(state, redraw);
  setUpDrive(state, redraw);
}
