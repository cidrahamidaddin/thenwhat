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

// 12 soft month colors. Tangerine is deliberately left out: in this app it
// means "progress / action", so a tangerine month would be confusing.
export const MONTH_COLORS = [
  '#9CCBEA', // Jan  ice blue
  '#D2A6D9', // Feb  lavender
  '#8FB39A', // Mar  sage
  '#F2B5C4', // Apr  blossom pink
  '#E8C872', // May  butter
  '#7FC4C0', // Jun  teal
  '#F0A9A0', // Jul  peach
  '#B5CF7A', // Aug  leaf
  '#C9A887', // Sep  wheat
  '#A3A0E0', // Oct  periwinkle
  '#B08B7A', // Nov  cocoa
  '#6E8FB0', // Dec  winter blue
];
export const UNCHECKED = '#B5B1A8'; // current month, before its check-in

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
    const fill = checkedIn.has(m) ? MONTH_COLORS[m] : UNCHECKED;
    const { x, y } = slots[i];
    marbles += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" fill="${fill}"/>`;
  }

  // Lid ridges: thin light lines across the dark lid.
  let ridges = '';
  for (let x = 23; x < 80; x += 3.2) {
    ridges += `<line x1="${x.toFixed(1)}" y1="5.5" x2="${x.toFixed(1)}" y2="15.5"/>`;
  }

  return `
<svg viewBox="0 0 100 140" role="img" aria-label="${label}" class="jar-svg">
  <!-- glass body (drawn first so marbles sit on top) -->
  <path d="M24,18 L24,30 C24,38 6,38 6,48 L6,124 Q6,136 18,136 L82,136 Q94,136 94,124 L94,48 C94,38 76,38 76,30 L76,18 Z"
        fill="rgba(255,255,255,0.65)"/>
  <g>${marbles}</g>
  <!-- glass outline -->
  <path d="M24,18 L24,30 C24,38 6,38 6,48 L6,124 Q6,136 18,136 L82,136 Q94,136 94,124 L94,48 C94,38 76,38 76,30 L76,18"
        fill="none" stroke="#BDB9AF" stroke-width="1.6" stroke-linejoin="round"/>
  <!-- shine: two soft white streaks on the left of the glass -->
  <path d="M13,56 Q11.5,88 13,116" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
  <path d="M13.5,122 L14,125" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
  <!-- screw lid -->
  <rect x="20" y="3" width="60" height="15" rx="3" fill="#1E2A3A"/>
  <g stroke="rgba(255,255,255,0.22)" stroke-width="0.9">${ridges}</g>
  <rect x="21" y="15.5" width="58" height="2.5" rx="1" fill="#2E3B4E"/>
</svg>`;
}
