/*
  The weekly check on screen (the rules are in lib/weeks.js).

    weekCard(goals, today)   the "Did you work on your goals this week?" card on the home screen
    yearGrid(goal, today)    a goal's 53 weeks as squares, plus buttons for the
                             weeks that can still be answered (goal page)
    mountWeekButtons(el, after)  makes the Yes / A bit / No buttons inside el work

  Every answer button carries its goal, week and answer in data- attributes,
  so one click listener on the card handles all of them.
*/
import { WEEKS, ANSWERS, weekOf, weekRange, canAnswer, answerFor, existedIn } from '../lib/weeks.js';
import { setWeekAnswer, DEMO_GOAL_ID } from '../lib/store.js';
import { isComplete } from '../lib/goals.js';
import { escapeHtml } from '../lib/html.js';
import { t, num, locale } from '../lib/i18n.js';

const LABEL = { yes: 'weekYes', bit: 'weekBit', no: 'weekNo' };

// "Dec 14 – 20" (in the current language)
export function rangeText(n) {
  const { start, end } = weekRange(n);
  const f = new Intl.DateTimeFormat(locale(), { month: 'short', day: 'numeric' });
  return start.getTime() === end.getTime() ? f.format(start) : f.formatRange(start, end);
}

// Yes / A bit / No for one goal and one week. The chosen one is pressed.
function answerButtons(goal, n, title) {
  const chosen = answerFor(goal, n);
  return `
    <div class="wk-buttons" role="group" aria-label="${escapeHtml(title)}">
      ${ANSWERS.map((a) => `
        <button type="button" class="wk-btn wk-${a}" data-goal="${escapeHtml(goal.id)}" data-week="${n}" data-answer="${a}"
          aria-pressed="${chosen === a}">${t(LABEL[a])}</button>`).join('')}
    </div>`;
}

function goalRow(goal, n) {
  return `
    <div class="wk-row">
      <p class="wk-title"><bdi>${escapeHtml(goal.title)}</bdi></p>
      ${answerButtons(goal, n, goal.title)}
    </div>`;
}

// The goals to ask about for week n: not finished, and added by the end of it.
const askable = (goals, n) => goals.filter((g) => g.id !== DEMO_GOAL_ID && !isComplete(g) && existedIn(g, n));
const allAnswered = (goals, n) => goals.every((g) => answerFor(g, n));

// Is the "Change" part of a finished card open? Kept here so it stays open
// when the screen is drawn again after an answer.
let doneOpen = false;

export function weekCard(goals, today) {
  const now = weekOf(today);
  if (now < 1 || now > WEEKS + 1) return ''; // only during 2027 (and its last few days after)

  const parts = [];
  // Last week, if something there is still empty and can be filled in.
  const last = now - 1;
  const lastGoals = last >= 1 ? askable(goals, last) : [];
  const lastMissing = lastGoals.length && !allAnswered(lastGoals, last);
  if (lastMissing) {
    parts.push(`
      <div class="wk-part wk-missed">
        <h3>${t('weekMissedTitle', rangeText(last))}</h3>
        <p class="meta">${t('weekMissedText')}</p>
        ${lastGoals.map((g) => goalRow(g, last)).join('')}
      </div>`);
  }

  // This week (not after 2027 has ended).
  const thisGoals = now <= WEEKS ? askable(goals, now) : [];
  if (thisGoals.length) {
    const rows = thisGoals.map((g) => goalRow(g, now)).join('');
    if (allAnswered(thisGoals, now) && !lastMissing) {
      // All done: just a thin line, which opens to change an answer.
      return `
      <details class="card week-card week-done" ${doneOpen ? 'open' : ''}>
        <summary><span>${t('weekDone')}</span><span class="wk-change">${t('weekChange')}</span></summary>
        <div class="wk-part">${rows}</div>
      </details>`;
    }
    doneOpen = false;
    parts.push(`
      <div class="wk-part">
        <h3>${t('weekTitle')}</h3>
        <p class="meta">${rangeText(now)}</p>
        ${rows}
      </div>`);
  }
  if (!parts.length) return '';
  return `<section class="card week-card">${parts.join('')}</section>`;
}

// A goal's year: 53 small squares, colored by answer. Weeks that are still
// open get buttons underneath.
export function yearGrid(goal, today) {
  const now = weekOf(today);
  if (now < 1) return '';
  const counts = { yes: 0, bit: 0, no: 0 };
  let squares = '';
  for (let n = 1; n <= WEEKS; n++) {
    const a = answerFor(goal, n);
    if (a) counts[a]++;
    const state = a || (n > now ? 'future' : n === now ? 'now' : 'empty');
    const name = `${rangeText(n)}: ${a ? t(LABEL[a]) : t('weekNoAnswer')}`;
    squares += `<span class="wk-sq wk-sq-${state}" title="${name}"></span>`;
  }
  const open = [now - 1, now].filter((n) => canAnswer(n, today) && !isComplete(goal) && existedIn(goal, n));
  const rows = open.reverse().map((n) => `
    <div class="wk-row">
      <p class="wk-title">${n === now ? t('weekThis') : t('weekLast')} <span class="meta">${rangeText(n)}</span></p>
      ${answerButtons(goal, n, n === now ? t('weekThis') : t('weekLast'))}
    </div>`).join('');

  return `
    <div class="wk-year">
      <p class="label">${t('weekYearTitle')}</p>
      <div class="wk-grid" role="img" aria-label="${t('weekSummary', num(counts.yes), num(counts.bit), num(counts.no))}">${squares}</div>
      <p class="meta wk-legend">
        <span><i class="wk-sq wk-sq-yes"></i>${t('weekYes')} ${num(counts.yes)}</span>
        <span><i class="wk-sq wk-sq-bit"></i>${t('weekBit')} ${num(counts.bit)}</span>
        <span><i class="wk-sq wk-sq-no"></i>${t('weekNo')} ${num(counts.no)}</span>
      </p>
      ${rows}
    </div>`;
}

// after(): called after an answer is saved, to draw the part again
// (the home screen redraws by itself when the data changes).
export function mountWeekButtons(el, after = () => {}) {
  if (!el) return;
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('.wk-btn');
    if (!btn) return;
    setWeekAnswer(btn.dataset.goal, Number(btn.dataset.week), btn.dataset.answer);
    after();
  });
  el.addEventListener('toggle', () => { if (el.matches('details')) doneOpen = el.open; });
}
