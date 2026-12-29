import { pickCourses } from './courses.ts';
import { read, write } from './storage.ts';
import type { Candidate, Choices, Course, DriveMinutes, MaxWind, Settings, State } from './types.ts';

const SETTINGS = 'golf-settings';

/** Starts from what was kept on this device. */
export function createState(): State {
  // The settings form fills in whatever is missing.
  const settings = read<Settings>(SETTINGS) || ({} as Settings);
  const courses = pickCourses(settings);
  const member = courses.map(({ name }) => [name, Boolean(settings.member?.[name])]);
  return {
    settings: { ...settings, member: { ...settings.member, ...Object.fromEntries(member) } },
    courses,
    day: null,
    forecasts: null,
    fetchedAt: 0,
    ensembles: [],
    notices: [],
    comparisons: [],
    isFindingDrive: false,
  };
}

export const saveSettings = ({ settings }: State) => write(SETTINGS, settings);
export const canSave = () => Boolean(read(SETTINGS));

export const isMember = ({ settings }: State, course: Course) => settings.member[course.name];
export const driveTo = ({ settings }: State, course: Course): DriveMinutes => settings.trip?.minutes?.[course.name];

/** The golfer's settings in the form the planner takes. */
export const choices = ({ settings }: State): Choices => ({
  tee: settings.tee,
  hours: Number(settings.len),
  maxWind: Number(settings.max) as MaxWind,
});

/** Each course with all that is known about it, for the planner. */
export const candidates = (state: State): Candidate[] =>
  state.courses.map((course, i) => ({
    course,
    forecast: state.forecasts?.[i],
    ensemble: state.ensembles[i],
    notice: state.notices[i],
    isMember: isMember(state, course),
    driveMinutes: driveTo(state, course),
    comparisons: state.comparisons.flatMap(({ label, fetchedAt, forecasts }) => {
      const forecast = forecasts[i];
      return forecast ? [{ label, fetchedAt, forecast }] : [];
    }),
  }));
