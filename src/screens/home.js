/*
  Home screen: the top card (jar + date + next check-in) and the goal list.
  renderHome() returns an HTML string; main.js puts it on the page.
*/
import {
  YEAR, DAYS_IN_YEAR, dayOfYear, daysBetween, nextCheckIn,
  countdownText, formatLong, formatMonthDay,
} from '../lib/dates.js';
import { jarSvg } from '../components/jar.js';
import { categoryColor, progress } from '../lib/goals.js';
import { escapeHtml } from '../lib/html.js';
import { t, num, categoryLabel } from '../lib/i18n.js';

const icons = {
  person: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
  chevron: `<svg class="dir" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`,
};

// ---- Top card -------------------------------------------------------------

function topCard(today, checkedIn) {
  const day = dayOfYear(today);
  let main, box;

  if (today.getFullYear() < YEAR) {
    // Before 2027: count down to the start, jar is empty.
    const n = daysBetween(today, new Date(YEAR, 0, 1));
    main = `<p class="eyebrow">${formatLong(today)}</p>
            <h2 class="day">${t('startsIn', num(YEAR), n)}</h2>`;
    box = `<span>${t('firstCheckIn')}</span><strong>${formatMonthDay(new Date(YEAR, 0, 31))}</strong>`;
  } else if (today.getFullYear() > YEAR) {
    main = `<p class="eyebrow">${formatLong(today)}</p><h2 class="day">${t('yearDone', num(YEAR))}</h2>`;
    box = `<span>${t('yourYear')}</span><strong>${t('seeReview')}</strong>`;
  } else {
    const next = nextCheckIn(today);
    const when = countdownText(today, next);
    main = `<p class="eyebrow">${formatLong(today)}</p>
            <h2 class="day">${t('dayOf', num(day), num(DAYS_IN_YEAR))}</h2>`;
    box = when === t('today')
      ? `<span>${t('checkIn')}</span><strong>${t('today')}</strong>`
      : `<span>${t('nextCheckIn')}</span><strong><span class="nowrap">${formatMonthDay(next)} ·</span> <span class="nowrap">${when}</span></strong>`;
  }

  return `
  <section class="card top-card">
    <a class="jar-link" href="#/jar" aria-label="${t('openJarLabel', num(Math.min(day, DAYS_IN_YEAR)), num(DAYS_IN_YEAR))}">
      <div class="jar-small">${jarSvg({ day, checkedIn })}</div>
      <span class="open-jar">${t('openJar')} ${icons.chevron}</span>
    </a>
    <div class="top-info">
      ${main}
      <div class="checkin-box">${box}</div>
    </div>
  </section>`;
}

// ---- Goal cards -----------------------------------------------------------

function goalDetail(goal) {
  const p = progress(goal);

  if (goal.kind === 'number') {
    return `
      <div class="bar" role="progressbar"
           aria-valuemin="0" aria-valuemax="${goal.target}" aria-valuenow="${goal.current}">
        <div style="width:${(p * 100).toFixed(1)}%"></div>
      </div>
      <p class="meta">${t('numberProgress', num(goal.current), num(goal.target), goal.unit ? `<bdi>${escapeHtml(goal.unit)}</bdi>` : '')}</p>`;
  }

  if (goal.kind === 'steps') {
    const doneCount = goal.steps.filter((s) => s.done).length;
    const next = goal.steps.find((s) => !s.done);
    const segs = goal.steps.map((s) => `<span class="${s.done ? 'on' : ''}"></span>`).join('');
    return `
      <div class="segments" aria-label="${t('stepsProgress', num(doneCount), num(goal.steps.length))}">${segs}</div>
      <p class="meta">${t('stepsProgress', num(doneCount), num(goal.steps.length))}${next ? t('nextStep', `<bdi>${escapeHtml(next.text)}</bdi>`) : t('allDone')}</p>`;
  }

  return `<p class="meta">${t('yesnoMeta')}</p>`;
}

function goalCard(goal) {
  return `
  <a class="card goal-card" href="#/goal/${encodeURIComponent(goal.id)}">
    <div class="goal-head">
      <h3><bdi>${escapeHtml(goal.title)}</bdi></h3>
      <span class="category" style="color:${categoryColor(goal.category)}">${escapeHtml(categoryLabel(goal.category))}</span>
    </div>
    ${goalDetail(goal)}
  </a>`;
}

function emptyGoals() {
  return `
  <a class="card empty" href="#/goal/new">
    <h3>${t('addFirstTitle')}</h3>
    <p class="meta">${t('addFirstText')}</p>
  </a>`;
}

// The "Share my 2027 goals" banner shows from late December to January 31,
// once at least one goal exists.
function shareBanner(today, goals) {
  const inWindow = today.getFullYear() < YEAR || (today.getFullYear() === YEAR && today.getMonth() === 0);
  if (!inWindow || goals.length === 0) return '';
  return `<a class="share-banner" href="#/share">${t('shareGoals', num(YEAR))} ${icons.chevron}</a>`;
}

// ---- Whole screen ---------------------------------------------------------

export function renderHome({ today, goals, checkedIn }) {
  return `
  <div class="screen home">
    <header class="app-bar">
      <h1>${t('appName')}</h1>
      <a class="icon-btn" href="#/menu" aria-label="${t('account')}">${icons.person}</a>
    </header>

    <div class="home-layout">
      <div class="home-side">
        ${topCard(today, checkedIn)}
        ${shareBanner(today, goals)}
      </div>

      <div class="home-main">
        <div class="section-head">
          <h2>${t('yourGoals')}</h2>
          <a class="icon-btn" href="#/goal/new" aria-label="${t('addGoal')}">${icons.plus}</a>
        </div>

        <div class="goal-list">
          ${goals.length ? goals.map(goalCard).join('') : emptyGoals()}
        </div>
      </div>
    </div>
  </div>`;
}
