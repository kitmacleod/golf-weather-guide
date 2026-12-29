// Draws whichever part of the UK holds the courses, and finds each label a clear space.
import { COAST } from '../coast.ts';
import { escapeHtml } from './html.ts';
import type { Course, Position } from '../types.ts';

const WIDTH = 600;
const HEIGHT = 430;
const PIN = 19;
const EMPTY_PIN = 9;
/** Name, longitude, latitude. */
const TOWNS: [string, number, number][] = [
  ['Aberdeen', -2.1, 57.15],
  ['Inverness', -4.22, 57.48],
  ['Peterhead', -1.79, 57.51],
  ['Dundee', -2.97, 56.46],
  ['Perth', -3.43, 56.4],
  ['Edinburgh', -3.19, 55.95],
  ['Glasgow', -4.25, 55.86],
  ['Oban', -5.47, 56.41],
  ['Dumfries', -3.61, 55.07],
  ['Newcastle', -1.61, 54.97],
  ['Belfast', -5.93, 54.6],
  ['Leeds', -1.55, 53.8],
  ['Manchester', -2.24, 53.48],
  ['Liverpool', -2.99, 53.41],
  ['Norwich', 1.3, 52.63],
  ['Birmingham', -1.9, 52.48],
  ['Cardiff', -3.18, 51.48],
  ['Bristol', -2.59, 51.45],
  ['London', -0.13, 51.51],
  ['Southampton', -1.4, 50.9],
  ['Plymouth', -4.14, 50.37],
  ['Thurso', -3.52, 58.59],
];

type Box = [left: number, top: number, right: number, bottom: number];
interface Point {
  x: number;
  y: number;
}
interface Pin extends Point {
  course: Course;
  radius: number;
  score?: number;
  isBest?: boolean;
}
type View = ReturnType<typeof fitView>;
type Layout = ReturnType<typeof createLayout>;

const fixed = (number: number) => number.toFixed(1);

/** A view that fits every course: {x(lon), y(lat), degrees of latitude in view}. */
function fitView(courses: Position[]) {
  const range = (values: number[]) => [Math.min(...values), Math.max(...values)];
  const [west, east] = range(courses.map((course) => course.lon));
  const [south, north] = range(courses.map((course) => course.lat));
  const middle = { lon: (west + east) / 2, lat: (south + north) / 2 };
  const shrink = Math.cos((middle.lat * Math.PI) / 180); // a degree of longitude is shorter further north
  const degrees = Math.max(1, (north - south) * 1.5, (((east - west) * shrink * HEIGHT) / WIDTH) * 1.6);
  const scale = HEIGHT / degrees;
  return {
    degrees,
    x: (lon: number) => WIDTH / 2 + (lon - middle.lon) * shrink * scale,
    y: (lat: number) => HEIGHT / 2 - (lat - middle.lat) * scale,
  };
}

/** Keeps track of the space already used. Boxes are [left, top, right, bottom]. */
function createLayout() {
  const taken: Box[] = [];
  const isFree = ([left, top, right, bottom]: Box) =>
    left >= 4 &&
    top >= 4 &&
    right <= WIDTH - 4 &&
    bottom <= HEIGHT - 4 &&
    !taken.some((box) => left < box[2] && right > box[0] && top < box[3] && bottom > box[1]);

  /** Where to write text beside a point, or null when there is no room. */
  function place(text: string, x: number, y: number, gap: number, size: number): Point | null {
    const width = text.length * size * 0.56;
    const height = size * 1.15;
    const corners = [
      [x - gap - width, y - height / 2],
      [x + gap, y - height / 2],
      [x - width / 2, y + gap],
      [x - width / 2, y - gap - height],
      [x - gap - width, y + gap * 0.6],
      [x + gap, y + gap * 0.6],
    ];
    const corner = corners.find(([left, top]) => isFree([left, top, left + width, top + height]));
    if (!corner) return null;
    const [left, top] = corner;
    taken.push([left, top, left + width, top + height]);
    return { x: left, y: top + height * 0.8 };
  }
  return { isFree, place, take: (box: Box) => taken.push(box) };
}

function labelSvg(text: string, position: Point | null, size: number, isQuiet = false): string {
  if (!position) return '';
  const quiet = isQuiet ? ';font-weight:400;opacity:.75' : '';
  return `<text x="${fixed(position.x)}" y="${fixed(position.y)}" style="font-size:${size}px${quiet}">${escapeHtml(text)}</text>`;
}

function pinSvg({ x, y, score, isBest }: Pin): string {
  const circle = (r: number, fill: string) => `<circle r="${r}" fill="${fill}" stroke="var(--ink)" stroke-width="2"/>`;
  const content =
    score === undefined
      ? circle(EMPTY_PIN, 'var(--soft)')
      : circle(PIN, isBest ? 'var(--gorse)' : 'var(--bg)') +
        `<text y="6" text-anchor="middle" style="font-size:17px;font-weight:800;${isBest ? 'fill:#12303b' : ''}">${score}</text>`;
  return `<g transform="translate(${fixed(x)} ${fixed(y)})">${content}</g>`;
}

function townsSvg(view: View, layout: Layout): string {
  return TOWNS.map(([name, lon, lat]) => {
    const x = view.x(lon);
    const y = view.y(lat);
    const isInView = x > 10 && x < WIDTH - 10 && y > 10 && y < HEIGHT - 10;
    if (!isInView || !layout.isFree([x - 4, y - 4, x + 4, y + 4])) return '';
    const position = layout.place(name, x, y, 7, 15);
    if (!position) return '';
    return (
      `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="2.5" fill="var(--ink)" opacity=".6"/>` +
      labelSvg(name, position, 15, true)
    );
  }).join('');
}

function landSvg(view: View): string {
  const isNear = ([lon, lat]: [number, number]) =>
    view.x(lon) > -WIDTH && view.x(lon) < 2 * WIDTH && view.y(lat) > -HEIGHT && view.y(lat) < 2 * HEIGHT;
  const outline = COAST.filter((ring) => ring.some(isNear))
    .map((ring) => `M${ring.map(([lon, lat]) => `${fixed(view.x(lon))} ${fixed(view.y(lat))}`).join('L')}Z`)
    .join('');
  const stroke = view.degrees > 3 ? 0.7 : 1.5;
  return `<path d="${outline}" fill="var(--land)" stroke="var(--ink)" stroke-width="${stroke}" stroke-linejoin="round"/>`;
}

/** The inside of the map: rounds are {course, score}, best first; shut are courses without a round. */
export function mapSvg(rounds: { course: Course; score: number }[], shut: Course[]): string {
  const view = fitView([...rounds.map((round) => round.course), ...shut]);
  const layout = createLayout();
  const pins: Pin[] = [
    ...rounds.map(({ course, score }, i) => ({ course, score, isBest: i === 0, radius: PIN })),
    ...shut.map((course) => ({ course, radius: EMPTY_PIN })),
  ].map((pin) => ({ ...pin, x: view.x(pin.course.lon), y: view.y(pin.course.lat) }));

  for (const { x, y, radius } of pins) layout.take([x - radius, y - radius, x + radius, y + radius]);
  const names = pins.map(({ course, x, y, radius }) =>
    labelSvg(course.name, layout.place(course.name, x, y, radius + 7, 18), 18),
  );
  // The best course is drawn last, so it sits on top.
  return landSvg(view) + pins.map(pinSvg).reverse().join('') + names.join('') + townsSvg(view, layout);
}
