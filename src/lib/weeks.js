/*
  The weekly check: once a week, for each goal, "Did you work on it?"
  Yes / A bit / No.

  Weeks run Sunday to Saturday. Jan 1 and 2 (a Friday and Saturday) are
  too short to be a week, so they join the first full one: week 1 is
  Friday Jan 1 to Saturday Jan 9, 2027. Week 52, the last, is Sunday
  Dec 26 to Friday Dec 31. So 2027 has 52 weeks.

  A week is asked about at its end: it opens on its Saturday (Dec 31 for
  the last one) and can be answered until the next Friday. Then the next
  Saturday's week takes its place. Only one week is open at a time.

  Answers are saved on the goal itself, as a map from week number to answer:
    weeks: { "1": "yes", "2": "bit", "4": "no" }
  They're private: the copy of the goal on your public page leaves them out
  (store.js PAGE_FIELDS).

  Older weeks are fixed, so a missed one stays empty: otherwise the whole
  year could be filled in at once and the grid would mean nothing.
*/
import { YEAR, daysBetween } from './dates.js';

export const WEEKS = 52;
export const ANSWERS = ['yes', 'bit', 'no'];

// The first full week's Sunday: Jan 3, 2027.
const FIRST_SUNDAY = new Date(YEAR, 0, 3);

// Which week a date is in: 1..52 during 2027 (Jan 1 and 2 are in week 1).
// Below 1 before 2027, above 52 after it.
export function weekOf(date) {
  const n = Math.floor(daysBetween(FIRST_SUNDAY, date) / 7) + 1;
  return n === 0 && date.getFullYear() === YEAR ? 1 : n;
}

// First and last day of a week, kept inside 2027.
export function weekRange(n) {
  const start = new Date(YEAR, 0, 3 + (n - 1) * 7 - (n === 1 ? 2 : 0));
  const end = new Date(YEAR, 0, 3 + (n - 1) * 7 + 6);
  const jan1 = new Date(YEAR, 0, 1);
  const dec31 = new Date(YEAR, 11, 31);
  return { start: start < jan1 ? jan1 : start, end: end > dec31 ? dec31 : end };
}

// The week that can be answered today (0: none). On a Saturday (or Dec 31)
// it's the week ending today; Sunday to Friday it's the week that ended
// last Saturday.
export function openWeek(today) {
  const w = weekOf(today);
  if (w >= 1 && w <= WEEKS && daysBetween(weekRange(w).end, today) >= 0) return w;
  const last = w - 1;
  return last >= 1 && last <= WEEKS ? last : 0;
}

// Is this the week that ends today? ("this week" rather than "last week")
export const endsToday = (n, today) => n === weekOf(today);

// Can this week's answer still be given or changed today?
export function canAnswer(n, today) {
  return n >= 1 && n === openWeek(today);
}

export const answerFor = (goal, n) => goal.weeks?.[String(n)];

// Was the goal around by the end of that week? (No asking about a week
// before you added it.)
export function existedIn(goal, n) {
  if (!goal.createdAt) return true;
  const { end } = weekRange(n);
  const added = new Date(goal.createdAt);
  return daysBetween(added, end) >= 0;
}
