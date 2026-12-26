import { pickCourses } from './courses.js';
import { read, write } from './storage.js';

const SETTINGS = 'golf-settings';

/**
 * Everything the page shows is drawn from this one object.
 *
 * settings     kept on this device: {tee, len, max, unit, member: {course name: bool}, own: [added courses],
 *              hidden: [course names], trip: {postcode, minutes: {course name: minutes or null}}}
 * courses      the courses shown. The lists below follow the same order.
 */
export function createState() {
  const settings = read(SETTINGS) || {};
  const courses = pickCourses(settings);
  const member = courses.map(({ name }) => [name, Boolean(settings.member?.[name])]);
  return {
    settings: { ...settings, member: { ...settings.member, ...Object.fromEntries(member) } },
    courses,
    day: null,
    forecasts: null,
    fetchedAt: null,
    ensembles: [],
    notices: [],
    comparisons: [], // {source, label, forecasts, fetchedAt} for each other weather service
    isFindingDrive: false,
  };
}

export const saveSettings = ({ settings }) => write(SETTINGS, settings);
export const canSave = () => Boolean(read(SETTINGS));

export const isMember = ({ settings }, course) => settings.member[course.name];
export const driveTo = ({ settings }, course) => settings.trip?.minutes?.[course.name];

/** The golfer's settings in the form the planner takes. */
export const choices = ({ settings }) => ({
  tee: settings.tee,
  hours: Number(settings.len),
  maxWind: Number(settings.max),
});

/** Each course with all that is known about it, for the planner. */
export const candidates = (state) =>
  state.courses.map((course, i) => ({
    course,
    forecast: state.forecasts[i],
    ensemble: state.ensembles[i],
    notice: state.notices[i],
    isMember: isMember(state, course),
    driveMinutes: driveTo(state, course),
    comparisons: state.comparisons
      .map(({ label, forecasts, fetchedAt }) => ({ label, fetchedAt, forecast: forecasts[i] }))
      .filter(({ forecast }) => forecast),
  }));
