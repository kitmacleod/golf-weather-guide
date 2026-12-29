// The shapes that more than one part of the app uses.
// Days are 'YYYY-MM-DD' and times 'YYYY-MM-DDTHH:MM', both in UK time. Speeds are mph unless a name says otherwise.

export type MaxWind = 10 | 20 | 30;

/** One value for each hour. Services send null where they have none. */
export type Series = (number | null)[];

export interface Position {
  lat: number;
  lon: number;
}

// ---- Courses

export interface Fee {
  from: string;
  to: string;
  week: number;
  /** The price on Saturdays and Sundays, where it differs. */
  weekend?: number;
  /** The price is not from the club's own current page. */
  about?: boolean;
  other?: string;
}

interface CourseBasics extends Position {
  name: string;
  kind: string;
  /** Share of recent rain that still matters. Links are sandy, so they drain fast. */
  drain: number;
  /** The clubhouse as [longitude, latitude], for the drive. */
  gate: [number, number];
  /** Earliest visitor tee time by weekday (0 = Sunday). */
  visitors: Record<number, number>;
  fees: Fee[];
}
export interface BuiltInCourse extends CourseBasics {
  isAdded?: false;
  phone: string;
  statusPage?: string;
  feesPage?: string;
}
export interface AddedCourse extends CourseBasics {
  isAdded: true;
}
export type Course = BuiltInCourse | AddedCourse;

/** A course someone added, as it is kept on their device. */
export interface SavedCourse extends Position {
  name: string;
  place: string;
  links?: boolean;
}

/** What a scheduled job last read from a club's website. */
export interface Notice {
  text?: string;
  checked?: string;
  problem?: string;
  feesChanged?: boolean | null;
  feesChecked?: string;
  feesProblem?: string;
}

// ---- Forecasts

export type HourlyKey =
  | 'temperature_2m'
  | 'apparent_temperature'
  | 'precipitation'
  | 'snow_depth'
  | 'wind_speed_10m'
  | 'wind_gusts_10m'
  | 'cloud_cover'
  | 'visibility'
  | 'weather_code'
  | 'soil_temperature_0cm'
  | 'is_day';
export type HourlyWeather = { time: string[] } & Record<HourlyKey, Series>;

/** A forecast as Open-Meteo sends it. */
export interface Forecast {
  hourly: HourlyWeather;
  daily: { time: string[]; sunrise: string[]; sunset: string[] };
}

export type MemberWindKey = `wind_speed_10m${string}`;
export type MemberRainKey = `precipitation${string}`;
/** Many versions of the same forecast, each with its own wind and rain. */
export interface Ensemble {
  hourly: { time: string[] } & Record<MemberWindKey, Series> & Record<MemberRainKey, Series>;
}

/** The Met Office forecast as Open-Meteo sends it. */
export interface MetForecast {
  hourly: { time: string[] } & Record<'temperature_2m' | 'precipitation' | 'wind_speed_10m' | 'wind_gusts_10m', Series>;
}

/** Another service's forecast, ready to compare. */
export type ComparableForecast = { time: string[] } & Record<'temp' | 'wind' | 'gust' | 'rain', Series>;

/** What a scheduled job last fetched from one service. */
export interface Feed {
  fetched: string;
  courses: Record<string, ComparableForecast>;
}

// ---- Rounds

interface FactorBasics {
  label: string;
  /** Points lost. */
  points: number;
}
export type TextFactorId = 'temperature' | 'rain' | 'wet' | 'frost' | 'snow' | 'thunder' | 'fog' | 'dark' | 'status';
export interface TextFactor extends FactorBasics {
  id: TextFactorId;
  text: string;
}
export interface SpeedFactor extends FactorBasics {
  id: 'wind' | 'gust';
  speed: number;
}
/** One thing that can cost a round points. */
export type Factor = TextFactor | SpeedFactor;

export interface RoundWeather {
  wind: number;
  gust: number;
  temperature: number;
  rain: number;
  score: number;
}
export interface ScoredRound extends RoundWeather {
  course: Course;
  /** Index of the tee-off hour in the forecast. */
  start: number;
  factors: Factor[];
  frost: { points: number; text: string };
}
export interface Confidence {
  level: 'high' | 'medium' | 'low';
  score: [number, number];
  wind: [number, number];
}
export interface Round extends ScoredRound {
  time: string;
  teeHour: number;
  /** Index of the day's first hour in the forecast. */
  midnight: number;
  driveMinutes: DriveMinutes;
  confidence: Confidence | null;
}

// ---- Planning

/** null when there is no road route, undefined when the drive has not been worked out. */
export type DriveMinutes = number | null | undefined;

export interface Comparison {
  label: string;
  fetchedAt: number;
  forecast: ComparableForecast;
}

/** One course and all that is known about it. */
export interface Candidate {
  course: Course;
  forecast?: Forecast;
  ensemble?: Ensemble;
  notice?: Notice;
  isMember?: boolean;
  driveMinutes?: DriveMinutes;
  comparisons?: Comparison[];
}

/** What the golfer set. */
export interface Choices {
  /** 'any', or an hour such as '10'. */
  tee: string;
  /** Length of the round. */
  hours: number;
  maxWind: MaxWind;
}

/** A course on one day with its best round, or the reason there is none. */
export type Option = PlayableOption | ShutOption;
export interface PlayableOption {
  candidate: Candidate & { forecast: Forecast };
  course: Course;
  round: Round;
  why?: undefined;
}
export interface ShutOption {
  candidate: Candidate;
  course: Course;
  round?: undefined;
  why: string;
}

export interface OutlookRow {
  day: string;
  options: Option[];
  best?: PlayableOption;
}

// ---- What the page is showing

export interface Trip {
  /** Empty when the start was the device's own location. */
  postcode: string;
  minutes?: Record<string, number | null>;
}

/** Kept on this device. */
export interface Settings {
  tee: string;
  len: string;
  max: string;
  unit: string;
  member: Record<string, boolean>;
  /** Courses this person added. */
  own?: SavedCourse[];
  /** Names of built-in courses this person hid. */
  hidden?: string[];
  trip?: Trip;
}

export type ComparisonSource = 'metOffice' | 'metOfficeLate' | 'openWeather';
export interface ServiceForecasts {
  source: ComparisonSource;
  label: string;
  fetchedAt: number;
  forecasts: (ComparableForecast | undefined)[];
}

/** Everything the page shows is drawn from this one object. The lists follow the order of `courses`. */
export interface State {
  settings: Settings;
  courses: Course[];
  day: string | null;
  forecasts: (Forecast | undefined)[] | null;
  fetchedAt: number;
  ensembles: (Ensemble | undefined)[];
  notices: (Notice | undefined)[];
  comparisons: ServiceForecasts[];
  isFindingDrive: boolean;
}
