/*
  The jar, drawn as SVG.

  How the marbles work:
  1. We trace the jar's real outline as a list of points (the same curves the
     SVG path draws), so the maths and the drawing can't disagree.
  2. We lay out marble "slots" in a honeycomb pattern inside that outline,
     starting at the bottom row and working up. A slot is only kept if its
     centre is at least one radius + a small gap away from the glass.
  3. We pick the marble size (radius) so the jar holds exactly 365 slots,
     searching for it with a binary search.
  4. Day 1 goes in slot 0 (bottom left), day 365 in the last slot at the top.

  The SVG uses a viewBox of 100 x 140 "units"; the browser scales it to any size.
*/
import { YEAR, DAYS_IN_YEAR } from '../lib/dates.js';

// 12 month colors: shades of the palette's teal, salmon and butter yellow,
// ordered so neighbouring months never share a hue.
export const MONTH_COLORS = [
  '#6AB0AF', // Jan  teal
  '#F5A89A', // Feb  salmon
  '#F2D06B', // Mar  butter
  '#3F8F8E', // Apr  deep teal
  '#E8806E', // May  deep salmon
  '#E0B23E', // Jun  mustard
  '#A6D6D3', // Jul  light teal
  '#F9CFC5', // Aug  light salmon
  '#F7E3A6', // Sep  light butter
  '#2C6F6E', // Oct  dark teal
  '#D65F4E', // Nov  brick
  '#C9A03A', // Dec  gold
];

const CX = 50;          // centre line of the jar
const FILL_TOP = 33;    // a full jar is filled up to here (just under the neck)
const BOTTOM = 136;
// Gap between a marble and the middle of the glass line: half the outline's
// stroke width (1.6 / 2) plus a little air.
const GLASS_GAP = 0.8 + 0.6;

// The glass outline, as an SVG path (see jarSvg below).
const OUTLINE = 'M24,18 L24,30 C24,38 6,38 6,48 L6,124 Q6,136 18,136 L82,136 Q94,136 94,124 L94,48 C94,38 76,38 76,30 L76,18';

// The left half of the same outline as points, top to bottom.
// Curves are turned into many short straight pieces.
function leftOutline() {
  const pts = [[24, 18], [24, 30]];
  // Shoulder: cubic Bezier from (24,30) with controls (24,38), (6,38) to (6,48)
  for (let i = 1; i <= 40; i++) {
    const t = i / 40, u = 1 - t;
    pts.push([
      u ** 3 * 24 + 3 * u * u * t * 24 + 3 * u * t * t * 6 + t ** 3 * 6,
      u ** 3 * 30 + 3 * u * u * t * 38 + 3 * u * t * t * 38 + t ** 3 * 48,
    ]);
  }
  pts.push([6, 124]);
  // Bottom corner: quadratic Bezier from (6,124) with control (6,136) to (18,136)
  for (let i = 1; i <= 20; i++) {
    const t = i / 20, u = 1 - t;
    pts.push([u * u * 6 + 2 * u * t * 6 + t * t * 18, u * u * 124 + 2 * u * t * 136 + t * t * 136]);
  }
  pts.push([CX, BOTTOM]);
  return pts;
}
const LEFT = leftOutline();
// The whole outline: the left half plus its mirror image on the right.
const SEGMENTS = [];
for (let i = 0; i < LEFT.length - 1; i++) {
  const [a, b] = [LEFT[i], LEFT[i + 1]];
  SEGMENTS.push([a, b], [[100 - a[0], a[1]], [100 - b[0], b[1]]]);
}

// Shortest distance from point p to the line segment a-b.
function distToSegment(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

// Does a marble of radius r centred at (x, y) stay clear of the glass?
function fits(x, y, r) {
  return SEGMENTS.every(([a, b]) => distToSegment([x, y], a, b) >= r + GLASS_GAP);
}

// x of the left glass wall at height y (read off the outline points).
function leftWallX(y) {
  for (let i = 0; i < LEFT.length - 1; i++) {
    const [a, b] = [LEFT[i], LEFT[i + 1]];
    if (y >= a[1] && y <= b[1] && b[1] > a[1]) return a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
  }
  return CX;
}

// All slot centres for marbles of radius r, bottom row first, left to right.
function slotsFor(r) {
  const dx = r * 2.1;                   // a little gap between marbles
  const dy = dx * Math.sqrt(3) / 2;     // honeycomb row spacing
  const slots = [];
  let prevCount = -1;
  for (let y = BOTTOM - GLASS_GAP - r; y - r >= FILL_TOP; y -= dy) {
    // First guess: as many as fit across the jar at this height.
    const hw = CX - leftWallX(y) - GLASS_GAP - r;
    if (hw < 0) continue;
    let n = Math.floor((2 * hw) / dx) + 1;
    // Honeycomb: neighbouring rows must differ by one (odd/even) so each
    // marble sits in the dip between two below it.
    if (prevCount > 0 && n % 2 === prevCount % 2) n -= 1;
    // Then check the real distance to the glass (this matters on the curved
    // shoulders and bottom corners). Dropping one marble from each end keeps
    // the odd/even pattern.
    while (n > 0 && !fits(CX - ((n - 1) * dx) / 2, y, r)) n -= 2;
    if (n <= 0) continue;
    // Centre the row on the jar's centre line.
    const startX = CX - ((n - 1) * dx) / 2;
    for (let i = 0; i < n; i++) slots.push({ x: startX + i * dx, y });
    prevCount = n;
  }
  return slots;
}

// Binary search for the biggest radius whose layout still has >= 365 slots.
// We keep the first 365, so on Dec 31 the jar is full.
let cachedLayout = null;
function layout() {
  if (cachedLayout) return cachedLayout;
  let lo = 0.5, hi = 6;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (slotsFor(mid).length >= DAYS_IN_YEAR) lo = mid; else hi = mid;
  }
  cachedLayout = { r: lo, slots: slotsFor(lo).slice(0, DAYS_IN_YEAR) };
  return cachedLayout;
}

// Which month (0-11) each day of 2027 belongs to.
const DAY_MONTH = Array.from({ length: DAYS_IN_YEAR }, (_, i) => new Date(YEAR, 0, 1 + i).getMonth());

/**
 * jarSvg({ day, checkedIn })
 *  day:       how many marbles to show (Day N of 365)
 *  checkedIn: Set of month numbers (0-11) whose check-in is saved
 * Returns an SVG string.
 */
export function jarSvg({ day, checkedIn, label = 'Jar of marbles' }) {
  const { r, slots } = layout();
  const count = Math.min(Math.max(day, 0), DAYS_IN_YEAR);

  let marbles = '';
  for (let i = 0; i < count; i++) {
    const m = DAY_MONTH[i];
    const { x, y } = slots[i];
    const pos = `cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}"`;
    // Every marble gets a class for its month (m0 = January ... m11 = December)
    // so the full jar view can highlight one month's layer with CSS.
    // Unchecked marbles also get a class so their gray can change in dark mode.
    marbles += checkedIn.has(m)
      ? `<circle ${pos} class="m${m}" fill="${MONTH_COLORS[m]}"/>`
      : `<circle ${pos} class="m${m} marble-unchecked"/>`;
  }

  // Lid ridges: thin light lines around the lid, like the sketch.
  let ridges = '';
  for (let y = 6.5; y < 16; y += 2.6) {
    ridges += `<line x1="20" y1="${y.toFixed(1)}" x2="80" y2="${y.toFixed(1)}"/>`;
  }

  return `
<svg viewBox="0 0 100 140" role="img" aria-label="${label}" class="jar-svg">
  <!-- glass body (drawn first so marbles sit on top). Colors are CSS classes
       styled in app.css, so they switch with dark mode. -->
  <path class="jar-glass" d="${OUTLINE} Z"/>
  <g>${marbles}</g>
  <path class="jar-outline" d="${OUTLINE}"/>
  <!-- shine: a soft streak down the left of the glass -->
  <path class="jar-shine" d="M13,56 Q11.5,88 13,116"/>
  <!-- screw lid -->
  <rect class="jar-lid" x="20" y="3" width="60" height="15" rx="3"/>
  <g class="jar-ridges">${ridges}</g>
</svg>`;
}

// ---- Before 2027: the jar as an hourglass ------------------------------------
//
// From the launch (Dec 26, 2026) to midnight on Jan 1, the jar is full of
// sand that drains out of a hole in the bottom, a little every minute. At
// midnight it's empty, ready for the year's first marble.
export const SAND_START = new Date(YEAR - 1, 11, 26);
export const SAND_END = new Date(YEAR, 0, 1);

// How full the sand is now: 1 at the start, 0 at midnight on Jan 1.
export function sandLeft(now) {
  const f = (SAND_END - now) / (SAND_END - SAND_START);
  return Math.min(Math.max(f, 0), 1);
}

// Speckles in the sand, at fixed spots (so they don't jump as it drains).
const SPECKS = (() => {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: 90 }, () => [8 + rnd() * 84, FILL_TOP + 2 + rnd() * (BOTTOM - FILL_TOP - 2), rnd() < 0.5 ? 1 : 2]);
})();

let clipN = 0;
export function sandJarSvg({ now, label = 'Jar of sand' }) {
  const f = sandLeft(now);
  const id = `sand-${++clipN}`;
  const top = FILL_TOP + 2;
  // The sand's surface, with a dip in the middle over the hole, like the top
  // of an hourglass. The dip gets deeper as the sand runs low.
  const level = BOTTOM - f * (BOTTOM - top);
  const dip = Math.min(9, (BOTTOM - level) * 0.6);
  const sand = f > 0
    ? `<path class="sand" d="M0,${level.toFixed(2)} C26,${level.toFixed(2)} 40,${(level + dip).toFixed(2)} 50,${(level + dip).toFixed(2)} C60,${(level + dip).toFixed(2)} 74,${level.toFixed(2)} 100,${level.toFixed(2)} L100,140 L0,140 Z"/>`
    : '';
  const specks = f > 0 ? SPECKS.filter(([, y]) => y > level + 1.2).map(([x, y, k]) => `<circle class="speck speck-${k}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="0.55"/>`).join('') : '';
  // Grains falling out of the bottom while there's sand left.
  const grains = f > 0 ? [0, 1, 2, 3, 4].map((i) => `<circle class="grain" cx="50" cy="137.5" r="0.75" style="animation-delay:${(i * 0.24).toFixed(2)}s"/>`).join('') : '';

  let ridges = '';
  for (let y = 6.5; y < 16; y += 2.6) ridges += `<line x1="20" y1="${y.toFixed(1)}" x2="80" y2="${y.toFixed(1)}"/>`;

  return `
<svg viewBox="0 0 100 152" role="img" aria-label="${label}" class="jar-svg sand-svg" data-left="${f.toFixed(4)}">
  <defs><clipPath id="${id}"><path d="${OUTLINE} Z"/></clipPath></defs>
  <path class="jar-glass" d="${OUTLINE} Z"/>
  <g clip-path="url(#${id})">${sand}${specks}</g>
  <g class="grains">${grains}</g>
  <path class="jar-outline" d="${OUTLINE}"/>
  <path class="jar-shine" d="M13,56 Q11.5,88 13,116"/>
  <rect class="jar-lid" x="20" y="3" width="60" height="15" rx="3"/>
  <g class="jar-ridges">${ridges}</g>
</svg>`;
}
