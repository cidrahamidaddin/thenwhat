/*
  Date helpers. All of these use the phone's LOCAL date (what the user sees on
  their calendar), never UTC, so "Day N" changes at the user's midnight.
*/

export const YEAR = 2027;
export const DAYS_IN_YEAR = 365; // 2027 is not a leap year

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Whole days between two local dates, ignoring the time of day.
// We rebuild each date in UTC from its year/month/day so daylight-saving
// shifts (23- or 25-hour days) can't produce off-by-one errors.
export function daysBetween(a, b) {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86_400_000);
}

// 1..365 during 2027, 0 before it starts, 366+ after it ends.
export function dayOfYear(today) {
  const n = daysBetween(new Date(YEAR, 0, 1), today) + 1;
  return Math.max(0, n);
}

// Last day of a month (month is 0-based like JavaScript's Date).
// Day 0 of the NEXT month is the last day of this one.
export function lastDayOfMonth(year, month) {
  return new Date(year, month + 1, 0);
}

// The next check-in is the last day of the current month.
// Before 2027 it's January 31, 2027. Returns null once 2027 is over.
export function nextCheckIn(today) {
  if (today.getFullYear() < YEAR) return lastDayOfMonth(YEAR, 0);
  if (today.getFullYear() > YEAR) return null;
  return lastDayOfMonth(YEAR, today.getMonth());
}

// "Today", "Tomorrow" or "in N days"
export function countdownText(today, target) {
  const d = daysBetween(today, target);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return `in ${d} days`;
}

export function formatLong(date) {
  return date.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });
}

export function formatMonthDay(date) {
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

// While testing, add ?date=2027-03-15 to the URL to pretend it's that day.
export function getToday() {
  const param = new URLSearchParams(location.search).get('date');
  if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) {
    const [y, m, d] = param.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date();
}
