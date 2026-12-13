/*
  Sample check-ins and monthly notes, used until the real monthly check-in
  exists (step 2 of the January 31 milestone). They pretend every month
  BEFORE the current one has been checked in, each with a one-line note.
*/
import { YEAR } from './dates.js';

const NOTES = [
  'Started strong. Two books down and the gym card finally used.',
  'Short month, busy with exams. Still read one book.',
  'Ran my first 5K without stopping.',
  'Slow month. Cooked one new dish, a decent biryani.',
  'Finals done, GPA safe for now.',
  'Halfway. Dropped the 10K idea for now, kept the rest.',
  'Summer reading spree: three books.',
  'Travelled, did almost nothing on the list. That is fine.',
  'Back to routine, gym three times a week.',
  'Cooked two new dishes for friends.',
  'Tired month, but kept going.',
  'Last check-in. Proud of this year.',
];

// Months (0-11) whose check-in is saved.
export function sampleCheckedIn(today) {
  if (today.getFullYear() < YEAR) return new Set();
  if (today.getFullYear() > YEAR) return new Set([...Array(12).keys()]);
  return new Set([...Array(today.getMonth()).keys()]);
}

// Notes keyed by month number, only for checked-in months.
// One month is left without a note, because the note is optional.
export function sampleNotes(today) {
  const notes = {};
  for (const m of sampleCheckedIn(today)) {
    if (m !== 3) notes[m] = NOTES[m];
  }
  return notes;
}
