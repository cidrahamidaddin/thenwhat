/*
  Date helpers. All of these use the phone's LOCAL date (what the user sees on
  their calendar), never UTC, so "Day N" changes at the user's midnight.
*/

import { t, dateLong, dateMonthDay } from './i18n.js';

export const YEAR = 2027;
export const DAYS_IN_YEAR = 365; // 2027 is not a leap year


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

// "Today", "Tomorrow" or "in N days" (in the current language)
export function countdownText(today, target) {
  const d = daysBetween(today, target);
  if (d === 0) return t('today');
  if (d === 1) return t('tomorrow');
  return t('inDays', d);
}

// The date formats live in i18n.js, which knows the language.
export const formatLong = dateLong;          // Monday, March 15, 2027
export const formatMonthDay = dateMonthDay;  // March 31

// While testing, add ?date=2027-03-15 to the URL to pretend it's that day.
// Now, with the time of day (for the countdown sand). With ?date, that
// day at ?time=HH:MM (12:00 if not given).
export function getNow() {
  const params = new URLSearchParams(location.search);
  const day = params.get('date');
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
    const [y, m, d] = day.split('-').map(Number);
    const [hh, mm] = (params.get('time') || '12:00').split(':').map(Number);
    return new Date(y, m - 1, d, hh || 0, mm || 0);
  }
  return new Date();
}

export function getToday() {
  const param = new URLSearchParams(location.search).get('date');
  if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) {
    const [y, m, d] = param.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date();
}
