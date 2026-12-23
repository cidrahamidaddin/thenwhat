/*
  The weekly check: once a week, for each goal, "Did you work on it?"
  Yes / A bit / No.

  Weeks run Monday to Sunday. Week 1 is the one with January 1 in it
  (Friday Jan 1 to Sunday Jan 3, 2027); week 53 ends on Friday Dec 31.
  So 2027 has 53 weeks, and the first and last are short.

  Answers are saved on the goal itself, as a map from week number to answer:
    weeks: { "1": "yes", "2": "bit", "4": "no" }
  They're private: the copy of the goal on your public page leaves them out
  (store.js PAGE_FIELDS).

  You can answer this week and last week. Older weeks are fixed, so a
  missed one stays empty: otherwise the whole year could be filled in at
  once and the grid would mean nothing.
*/
import { YEAR, daysBetween } from './dates.js';

export const WEEKS = 53;
export const ANSWERS = ['yes', 'bit', 'no'];

// Monday of week 1: Dec 28, 2026.
const FIRST_MONDAY = new Date(YEAR - 1, 11, 28);

// Which week a date is in: 1..53 during 2027. Below 1 before 2027, above 53
// after it (so on Jan 1, 2028, "last week" is still week 53).
export function weekOf(date) {
  return Math.floor(daysBetween(FIRST_MONDAY, date) / 7) + 1;
}

// First and last day of a week, kept inside 2027.
export function weekRange(n) {
  const start = new Date(YEAR - 1, 11, 28 + (n - 1) * 7);
  const end = new Date(YEAR - 1, 11, 28 + (n - 1) * 7 + 6);
  const jan1 = new Date(YEAR, 0, 1);
  const dec31 = new Date(YEAR, 11, 31);
  return { start: start < jan1 ? jan1 : start, end: end > dec31 ? dec31 : end };
}

// Can this week's answer still be given or changed today?
export function canAnswer(n, today) {
  const now = weekOf(today);
  return n >= 1 && n <= WEEKS && (n === now || n === now - 1);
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
