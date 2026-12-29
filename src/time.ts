// Days are 'YYYY-MM-DD' and times 'YYYY-MM-DDTHH:MM', both in UK time, as Open-Meteo gives them.
// Hours of the day are numbers, so 9.5 is 09:30.

export const HOUR_MS = 36e5;
export const DAY_MS = 24 * HOUR_MS;

const ukParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** A moment, in milliseconds, as UK time. */
export function ukTime(ms: number): string {
  const parts = ukParts.formatToParts(new Date(ms)).map(({ type, value }) => [type, value]);
  const { year, month, day, hour, minute } = Object.fromEntries(parts);
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/** A moment, in milliseconds, as '04:00 2026-12-26'. */
export const ukStamp = (ms: number) => ukTime(ms).split('T').reverse().join(' ');

export const ukNow = () => ukTime(Date.now());
export const hourOf = (time: string) => Number(time.slice(11, 13)) + Number(time.slice(14, 16)) / 60;
export const weekday = (day: string) => new Date(`${day}T12:00Z`).getUTCDay();
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
export const plusMinutes = (time: string, minutes: number) =>
  new Date(Date.parse(`${time}:00Z`) + minutes * 6e4).toISOString().slice(0, 16);

/** 9.5 as '09:30'. */
export function clock(hour: number): string {
  const minutes = Math.floor(hour * 60 + 1e-6);
  const pad = (number: number) => String(number).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** 95 as '1 hr 35 min'. */
export function duration(minutes: number): string {
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;
  const rest = whole % 60;
  return `${Math.floor(whole / 60)} hr${rest ? ` ${rest} min` : ''}`;
}

const shortDay = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

export function dayName(day: string, today: string): string {
  const ahead = daysBetween(today, day);
  if (ahead === 0) return 'Today';
  if (ahead === 1) return 'Tomorrow';
  return shortDay.format(new Date(day));
}
