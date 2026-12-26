// Chooses tee times and compares courses.
//
// candidate  one course and all that is known about it: {course, forecast, ensemble, notice, isMember, driveMinutes}
// choices    what the golfer set: {tee: 'any' or an hour, hours: length of the round, maxWind: 10, 20 or 30 mph}
// now        the time in the UK, 'YYYY-MM-DDTHH:MM'
import { confidence, DAWN, lastTee, scoreRound, sunrise, TOLERANCE } from './scoring.js';
import { clock, daysBetween, duration, plusMinutes, weekday } from './time.js';

const timeOn = (day, hour) => `${day}T${clock(hour)}`;

/** Whole hours when a round can start in daylight on a day, leaving out those before `earliest`. */
export function startHours(forecast, day, hours, earliest) {
  const first = sunrise(forecast, day) - DAWN;
  const last = lastTee(forecast, day, hours) + TOLERANCE;
  return Array.from({ length: 24 }, (_, hour) => hour).filter(
    (hour) => hour >= first && hour <= last && timeOn(day, hour) >= earliest,
  );
}

/** What a club's notice means for a round. */
export function readNotice(text) {
  if (!text) return null;
  return {
    isClosed: /\b(course|courses)\b[^.]{0,30}\bclosed\b/i.test(text),
    hasWinterGreens: /(winter|temporary|temp) greens?|frost courses?/i.test(text),
    hasMats: /\bmats?\b/i.test(text),
  };
}

/** The course status as a scoring factor, or null when it costs nothing. */
function noticeFactor(notice) {
  if (!notice) return null;
  const parts = [
    notice.isClosed && { text: 'Closed now', points: 30 },
    notice.hasWinterGreens && { text: 'Winter greens', points: 10 },
    notice.hasMats && { text: 'mats', points: 3 },
  ].filter(Boolean);
  if (!parts.length) return null;
  return {
    id: 'status',
    label: 'Course status',
    text: parts.map((part) => part.text).join(', '),
    points: parts.reduce((total, part) => total + part.points, 0),
  };
}

/** The hours to try at a course, as {hours} or {why} when none is possible. */
function teeTimes({ course, forecast, isMember, driveMinutes }, day, choices, now) {
  const canArrive = Number.isFinite(driveMinutes) ? plusMinutes(now, driveMinutes) : now;
  const visitorsFrom = isMember ? 0 : course.visitors[weekday(day)] || 0;
  const visitorsOnly = `Visitors only from ${clock(visitorsFrom)}`;

  if (choices.tee === 'any') {
    const reachable = startHours(forecast, day, choices.hours, canArrive);
    const allowed = reachable.filter((hour) => hour >= visitorsFrom);
    if (allowed.length) return { hours: allowed };
    if (reachable.length) return { why: `${visitorsOnly}, too late to finish` };
    const isDriveTooLong = startHours(forecast, day, choices.hours, now).length > 0;
    return { why: isDriveTooLong ? 'Too far to drive and still finish in daylight' : 'No time left in daylight' };
  }

  const hour = Number(choices.tee);
  const latest = lastTee(forecast, day, choices.hours);
  if (timeOn(day, hour) < now) return { why: 'That tee time has passed' };
  if (timeOn(day, hour) < canArrive) return { why: 'Too far to drive in time' };
  if (hour < visitorsFrom) return { why: visitorsOnly };
  if (hour > latest + TOLERANCE) return { why: `Too late: tee off by ${clock(latest)}` };
  return { hours: [hour] };
}

/** The best round at one course on one day: {candidate, course, round}, or {candidate, course, why} when there is none. */
function bestRound(candidate, day, choices, now) {
  const { course, forecast, ensemble, notice, driveMinutes } = candidate;
  const none = (why) => ({ candidate, course, why });
  if (!forecast) return none('No forecast yet');

  // A notice describes the course now, so it only counts for today and tomorrow.
  const daysAhead = daysBetween(now.slice(0, 10), day);
  const status = daysAhead <= 1 ? readNotice(notice?.text) : null;
  if (status?.isClosed && daysAhead === 0) return none('The club says it is closed');

  const { hours, why } = teeTimes(candidate, day, choices, now);
  if (why) return none(why);

  const midnight = forecast.hourly.time.indexOf(`${day}T00:00`);
  const [best] = hours
    .map((hour) => scoreRound(course, forecast, midnight + hour, choices.hours, choices.maxWind))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.start - b.start);
  if (!best) return none('No forecast for this day yet');

  const factor = noticeFactor(status);
  const round = {
    ...best,
    ...(factor && { factors: [...best.factors, factor], score: Math.max(0, best.score - factor.points) }),
    time: forecast.hourly.time[best.start],
    teeHour: best.start - midnight,
    midnight,
    driveMinutes,
  };
  round.confidence = confidence(round, ensemble, choices.hours, choices.maxWind);
  return { candidate, course, round };
}

/** Every course for one day, in the order given. */
export const dayOptions = (candidates, day, choices, now) =>
  candidates.map((candidate) => bestRound(candidate, day, choices, now));

/** The options that have a round, best first. */
export const ranked = (options) =>
  options.filter((option) => option.round).sort((a, b) => b.round.score - a.round.score);

/** Every course on each day: [{day, options, best}], where best is missing when no round is possible. */
export const outlook = (candidates, days, choices, now) =>
  days.map((day) => {
    const options = dayOptions(candidates, day, choices, now);
    return { day, options, best: ranked(options)[0] };
  });

const ADVANTAGES = {
  wind: 'has less wind',
  gust: 'has lighter gusts',
  temperature: 'is milder',
  rain: 'is drier during the round',
  wet: 'has drier ground after the past two days',
  frost: 'has less trouble with frost',
  snow: 'has less snow',
  thunder: 'avoids the thunder',
  fog: 'avoids the fog',
  dark: 'has the daylight',
  status: 'is in better condition',
};

/** Why the first of two or more rounds, best first, beats the second. */
export function reason([first, second]) {
  const names = [first.course.name, second.course.name];
  if (first.score - second.score < 4) {
    const extraDrive = (first.driveMinutes ?? NaN) - (second.driveMinutes ?? NaN);
    const nearer = names[extraDrive > 0 ? 1 : 0];
    const advice =
      Math.abs(extraDrive) >= 10
        ? `and ${nearer} is the shorter drive by ${duration(Math.abs(extraDrive))}`
        : 'so pick whichever suits you';
    return `There is little between ${names[0]} and ${names[1]}, ${advice}.`;
  }
  const points = (round, id) => round.factors.find((factor) => factor.id === id)?.points || 0;
  const lead = (id) => points(second, id) - points(first, id);
  const [biggest] = second.factors.map((factor) => factor.id).sort((a, b) => lead(b) - lead(a));
  return `${names[0]} ${ADVANTAGES[biggest]} than ${names[1]}, the next best.`;
}
