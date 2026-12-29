/*
  Which reminder (if any) a person gets at this moment, from their goals.
  The same rules as the app (src/lib/weeks.js, goals.js, dates.js), worked
  out on the date in the person's own time zone.
*/
const YEAR = 2027;
const DEMO_GOAL_ID = 'tour-demo';
const DAY = 86_400_000;
// The date (as a UTC midnight number) and weekday where the person is.
function localDate(when, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short',
  }).formatToParts(when).map((x) => [x.type, x.value]));
  return { day: Date.UTC(+p.year, +p.month - 1, +p.day), year: +p.year, month: +p.month - 1, date: +p.day, weekday: p.weekday };
}

const JAN1 = Date.UTC(YEAR, 0, 1);
const WEEKS = 52;
// Weeks from Jan 1: Jan 1-7, Jan 8-14, ...; week 52 is Dec 24-31.
const weekOf = (day) => Math.min(Math.floor((day - JAN1) / DAY / 7) + 1, WEEKS);
const weekEnd = (n) => (n === WEEKS ? Date.UTC(YEAR, 11, 31) : JAN1 + ((n - 1) * 7 + 6) * DAY);

function progress(g) {
  if (g.kind === 'number') return g.target > 0 ? Math.min(g.current / g.target, 1) : 0;
  if (g.kind === 'steps') return g.steps?.length ? g.steps.filter((s) => s.done).length / g.steps.length : 0;
  return null;
}
const isComplete = (g) => (g.kind === 'yesno' ? g.achieved === true : progress(g) === 1);

function existedIn(g, n, tz) {
  if (!g.createdAt) return true;
  return localDate(new Date(g.createdAt), tz).day <= weekEnd(n);
}
const missing = (goals, n, tz) => goals.some((g) => existedIn(g, n, tz) && !g.weeks?.[String(n)]);

// 'weekLast' | 'week' | null (no monthly reminder: months light up from the weekly checks)
export function reminderFor(allGoals, when, tz) {
  const today = localDate(when, tz);
  if (today.year !== YEAR && today.year !== YEAR + 1) return null;
  const goals = allGoals.filter((g) => g.id !== DEMO_GOAL_ID && !isComplete(g));
  if (!goals.length) return null;
  // The year's last week (Dec 24-31) can still be answered until January 6:
  // its last-chance reminder comes that day.
  if (today.year === YEAR + 1) {
    return today.day === Date.UTC(YEAR + 1, 0, 6) && missing(goals, WEEKS, tz) ? 'weekLast' : null;
  }
  // A week is answered from its last day until the day before the next
  // week ends: remind on its last day, and on that last chance.
  const n = weekOf(today.day);
  if (today.day === weekEnd(n)) return missing(goals, n, tz) ? 'week' : null;
  if (n > 1 && today.day === weekEnd(n) - DAY) return missing(goals, n - 1, tz) ? 'weekLast' : null;
  return null;
}
