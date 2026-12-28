/*
  The weekly check: once a week, for each goal, "Did you work on it?"
  Yes / A bit / No.

  Weeks are counted from January 1: week 1 is Jan 1-7, week 2 Jan 8-14,
  and so on (2027 starts on a Friday, so they run Friday to Thursday).
  Week 52, the last, is Dec 24-31: it takes the year's leftover day.

  A week is asked about at its end: it opens on its last day and can be
  answered until the day before the next week ends. Then that week takes
  its place. Only one week is open at a time.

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

const JAN1 = new Date(YEAR, 0, 1);

// Which week a date is in: 1..52 during 2027 (Dec 31 is in week 52).
// Below 1 before 2027, above 52 after it.
export function weekOf(date) {
  const n = Math.floor(daysBetween(JAN1, date) / 7) + 1;
  return n === WEEKS + 1 && date.getFullYear() === YEAR ? WEEKS : n;
}

// First and last day of a week (week 52 ends on Dec 31).
export function weekRange(n) {
  const start = new Date(YEAR, 0, 1 + (n - 1) * 7);
  const end = n === WEEKS ? new Date(YEAR, 11, 31) : new Date(YEAR, 0, 1 + (n - 1) * 7 + 6);
  return { start, end };
}

// The last day week n can be answered: the day before the next week ends.
export function lastAnswerDay(n) {
  if (n < WEEKS) { const d = new Date(weekRange(n + 1).end); d.setDate(d.getDate() - 1); return d; }
  return new Date(YEAR, 11, 31 + 6); // the last week: a week after Dec 31
}

// The week that can be answered today (0: none): the week ending today,
// or else the one that ended before it.
export function openWeek(today) {
  const w = weekOf(today);
  if (w >= 1 && w <= WEEKS && daysBetween(weekRange(w).end, today) >= 0) return w;
  const last = w - 1;
  return last >= 1 && last <= WEEKS && daysBetween(today, lastAnswerDay(last)) >= 0 ? last : 0;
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

// ---- Months in the jar ------------------------------------------------------
//
// There's no separate monthly check-in: a month's marbles light up in its
// colour once any week of it has an answer (for any goal). A week counts
// for the month it ends in, so Jan 29 - Feb 4 is February's.
export const monthOfWeek = (n) => weekRange(n).end.getMonth();

// Is week n the last one of its month? (Its month's note is asked then.)
export const lastWeekOfMonth = (n) => n === WEEKS || monthOfWeek(n + 1) !== monthOfWeek(n);

// The months (0-11) that are lit, from your goals' weekly answers.
export function monthsLit(goals) {
  const lit = new Set();
  for (const g of goals) {
    if (g.id === 'tour-demo') continue;
    for (const [n, a] of Object.entries(g.weeks || {})) {
      const w = Number(n);
      if (a && w >= 1 && w <= WEEKS) lit.add(monthOfWeek(w));
    }
  }
  return lit;
}
