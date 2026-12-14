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

const icons = {
  person: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
  chevron: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`,
};

// ---- Top card -------------------------------------------------------------

function topCard(today, checkedIn) {
  const day = dayOfYear(today);
  let main, box;

  if (today.getFullYear() < YEAR) {
    // Before 2027: count down to the start, jar is empty.
    const n = daysBetween(today, new Date(YEAR, 0, 1));
    main = `<p class="eyebrow">${formatLong(today)}</p>
            <h2 class="day">2027 starts in ${n} ${n === 1 ? 'day' : 'days'}</h2>`;
    box = `<span>First check-in</span><strong>January 31</strong>`;
  } else if (today.getFullYear() > YEAR) {
    main = `<p class="eyebrow">${formatLong(today)}</p><h2 class="day">2027 is done</h2>`;
    box = `<span>Your year</span><strong>See the review</strong>`;
  } else {
    const next = nextCheckIn(today);
    const when = countdownText(today, next);
    main = `<p class="eyebrow">${formatLong(today)}</p>
            <h2 class="day">Day ${day} of ${DAYS_IN_YEAR}</h2>`;
    box = when === 'Today'
      ? `<span>Check-in</span><strong>Today</strong>`
      : `<span>Next check-in</span><strong><span class="nowrap">${formatMonthDay(next)} ·</span> <span class="nowrap">${when}</span></strong>`;
  }

  return `
  <section class="card top-card">
    <a class="jar-link" href="#/jar" aria-label="Open jar, ${Math.min(day, DAYS_IN_YEAR)} of ${DAYS_IN_YEAR} marbles">
      <div class="jar-small">${jarSvg({ day, checkedIn })}</div>
      <span class="open-jar">Open jar ${icons.chevron}</span>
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
      <p class="meta">${goal.current} of ${goal.target} ${escapeHtml(goal.unit || '')}</p>`;
  }

  if (goal.kind === 'steps') {
    const doneCount = goal.steps.filter((s) => s.done).length;
    const next = goal.steps.find((s) => !s.done);
    const segs = goal.steps.map((s) => `<span class="${s.done ? 'on' : ''}"></span>`).join('');
    return `
      <div class="segments" aria-label="${doneCount} of ${goal.steps.length} steps done">${segs}</div>
      <p class="meta">${doneCount} of ${goal.steps.length} steps${next ? ` · next: ${escapeHtml(next.text).toLowerCase()}` : ' · all done'}</p>`;
  }

  return `<p class="meta">Yes/no goal · decided in December</p>`;
}

function goalCard(goal) {
  return `
  <a class="card goal-card" href="#/goal/${encodeURIComponent(goal.id)}">
    <div class="goal-head">
      <h3>${escapeHtml(goal.title)}</h3>
      <span class="category" style="color:${categoryColor(goal.category)}">${escapeHtml(goal.category)}</span>
    </div>
    ${goalDetail(goal)}
  </a>`;
}

function emptyGoals() {
  return `
  <a class="card empty" href="#/goal/new">
    <h3>Add your first goal</h3>
    <p class="meta">A number to reach, steps to tick off, or a yes/no you decide in December.</p>
  </a>`;
}

// The "Share my 2027 goals" banner shows from late December to January 31,
// once at least one goal exists.
function shareBanner(today, goals) {
  const inWindow = today.getFullYear() < YEAR || (today.getFullYear() === YEAR && today.getMonth() === 0);
  if (!inWindow || goals.length === 0) return '';
  return `<a class="share-banner" href="#/share">Share my 2027 goals ${icons.chevron}</a>`;
}

// ---- Whole screen ---------------------------------------------------------

export function renderHome({ today, goals, checkedIn }) {
  return `
  <div class="screen home">
    <header class="app-bar">
      <h1>Then what?</h1>
      <a class="icon-btn" href="#/menu" aria-label="Account and more">${icons.person}</a>
    </header>

    <div class="home-layout">
      <div class="home-side">
        ${topCard(today, checkedIn)}
        ${shareBanner(today, goals)}
      </div>

      <div class="home-main">
        <div class="section-head">
          <h2>Your goals</h2>
          <a class="icon-btn" href="#/goal/new" aria-label="Add a goal">${icons.plus}</a>
        </div>

        <div class="goal-list">
          ${goals.length ? goals.map(goalCard).join('') : emptyGoals()}
        </div>
      </div>
    </div>
  </div>`;
}
