/*
  The jar, drawn as SVG.

  How the marbles work:
  1. We describe the inside of the jar with halfWidth(y): how far the glass is
     from the centre line at height y (bottom is rounded, top has shoulders).
  2. We lay out marble "slots" in a honeycomb pattern inside that shape,
     starting at the bottom row and working up.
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
const WALL = 1.8;       // glass thickness, marbles stay inside it
const FILL_TOP = 33;    // a full jar is filled up to here (just under the neck)
const BOTTOM = 136;

// Inner half-width of the jar at height y.
function halfWidth(y) {
  if (y < 18 || y > BOTTOM) return 0;
  if (y <= 30) return 26;                                   // neck
  if (y < 48) return 26 + 18 * Math.sin(((y - 30) / 18) * Math.PI / 2); // shoulders
  if (y <= 124) return 44;                                  // straight sides
  return 32 + Math.sqrt(Math.max(0, 144 - (y - 124) ** 2)); // rounded bottom corners
}

// All slot centres for marbles of radius r, bottom row first, left to right.
function slotsFor(r) {
  const dx = r * 2.1;                   // a little gap between marbles
  const dy = dx * Math.sqrt(3) / 2;     // honeycomb row spacing
  const slots = [];
  let prevCount = -1;
  for (let y = BOTTOM - WALL - r; y - r >= FILL_TOP; y -= dy) {
    // Use the narrower of the widths at the marble's top and bottom edge.
    const hw = Math.min(halfWidth(y - r), halfWidth(y + r)) - WALL - r;
    if (hw < 0) continue;
    // How many marbles fit in this row?
    let n = Math.floor((2 * hw) / dx) + 1;
    // Honeycomb: neighbouring rows must differ by one (odd/even) so each
    // marble sits in the dip between two below it.
    if (prevCount > 0 && n % 2 === prevCount % 2) n -= 1;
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
  <path class="jar-glass" d="M24,18 L24,30 C24,38 6,38 6,48 L6,124 Q6,136 18,136 L82,136 Q94,136 94,124 L94,48 C94,38 76,38 76,30 L76,18 Z"/>
  <g>${marbles}</g>
  <path class="jar-outline" d="M24,18 L24,30 C24,38 6,38 6,48 L6,124 Q6,136 18,136 L82,136 Q94,136 94,124 L94,48 C94,38 76,38 76,30 L76,18"/>
  <!-- shine: a soft streak down the left of the glass -->
  <path class="jar-shine" d="M13,56 Q11.5,88 13,116"/>
  <!-- screw lid -->
  <rect class="jar-lid" x="20" y="3" width="60" height="15" rx="3"/>
  <g class="jar-ridges">${ridges}</g>
</svg>`;
}
