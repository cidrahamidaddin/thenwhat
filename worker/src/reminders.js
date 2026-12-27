/*
  Which reminder (if any) a person gets at this moment, from their goals.
  The same rules as the app (src/lib/weeks.js, goals.js, dates.js), worked
  out on the date in the person's own time zone.
*/
const YEAR = 2027;
const DEMO_GOAL_ID = 'tour-demo';
const DAY = 86_400_000;
const FIRST_SUNDAY = Date.UTC(YEAR, 0, 3); // Sunday of the first full week (Jan 1-2 join week 1)

// The date (as a UTC midnight number) and weekday where the person is.
function localDate(when, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short',
  }).formatToParts(when).map((x) => [x.type, x.value]));
  return { day: Date.UTC(+p.year, +p.month - 1, +p.day), year: +p.year, month: +p.month - 1, date: +p.day, weekday: p.weekday };
}

const weekOf = (day) => Math.max(Math.floor((day - FIRST_SUNDAY) / DAY / 7) + 1, day >= Date.UTC(YEAR, 0, 1) ? 1 : 0);
const weekEnd = (n) => Math.min(FIRST_SUNDAY + ((n - 1) * 7 + 6) * DAY, Date.UTC(YEAR, 11, 31));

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

// 'month' | 'weekLast' | 'week' | null
export function reminderFor(allGoals, when, tz) {
  const today = localDate(when, tz);
  if (today.year !== YEAR) return null;
  const goals = allGoals.filter((g) => g.id !== DEMO_GOAL_ID && !isComplete(g));
  if (!goals.length) return null;
  const lastOfMonth = new Date(Date.UTC(today.year, today.month + 1, 0)).getUTCDate() === today.date;
  if (lastOfMonth) return 'month';
  // Weeks run Sunday to Saturday and are answered from their Saturday
  // until the next Friday: Saturday asks about the week, and Friday is the
  // last chance for the one that ended last Saturday.
  const n = weekOf(today.day);
  if (today.weekday === 'Sat' && n >= 1 && today.day >= weekEnd(n)) return missing(goals, n, tz) ? 'week' : null;
  if (today.weekday === 'Fri' && n > 1) return missing(goals, n - 1, tz) ? 'weekLast' : null;
  return null;
}
