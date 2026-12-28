/*
  Home screen: the top card (jar + date + next check-in), the weekly check
  card (components/weekCheck.js) and the goal list.
  renderHome() returns an HTML string; main.js puts it on the page, then
  calls mountHome() to make the weekly check's buttons work.
  ("Add from a list" lives on the new-goal screen.)
*/
import {
  YEAR, DAYS_IN_YEAR, dayOfYear, daysBetween,
  countdownText, formatLong, formatMonthDay, getNow,
} from '../lib/dates.js';
import { jarSvg, sandJarSvg } from '../components/jar.js';
import { WEEKS, weekOf, weekRange, openWeek, answerFor, existedIn } from '../lib/weeks.js';
import { dateWeekday as formatWeekday } from '../lib/i18n.js';
import { getGoals, DEMO_GOAL_ID } from '../lib/store.js';
import { categoryColor, progress, isComplete } from '../lib/goals.js';
import { escapeHtml } from '../lib/html.js';
import { appHeader, pageHeading } from '../components/header.js';
import { weekCard, mountWeekButtons } from '../components/weekCheck.js';
import { friendsSection, mountFriends } from '../components/friendsWeek.js';
import { t, num, categoryLabel, dateFull } from '../lib/i18n.js';

const icons = {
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
    box = `<span>${t('firstWeekCheck')}</span><strong>${formatWeekday(weekRange(1).end)}</strong>`;
  } else if (today.getFullYear() > YEAR) {
    main = `<p class="eyebrow">${formatLong(today)}</p><h2 class="day">${t('yearDone', num(YEAR))}</h2>`;
    box = `<span>${t('yourYear')}</span><strong>${t('seeReview')}</strong>`;
  } else {
    main = `<p class="eyebrow">${formatLong(today)}</p>
            <h2 class="day">${t('dayOf', num(day), num(DAYS_IN_YEAR))}</h2>`;
    // The weekly check: open now (and not all answered), or when the next one is.
    const open = openWeek(today);
    const goals = getGoals().filter((g) => g.id !== DEMO_GOAL_ID && !isComplete(g) && existedIn(g, open));
    if (open && goals.some((g) => !answerFor(g, open))) {
      box = `<span>${t('weekCheckLabel')}</span><strong>${t('weekCheckNow')}</strong>`;
    } else {
      const w = weekOf(today);
      const next = weekRange(daysBetween(weekRange(w).end, today) >= 0 ? w + 1 : w).end;
      box = w >= WEEKS && daysBetween(weekRange(WEEKS).end, today) >= 0
        ? `<span>${t('weekCheckLabel')}</span><strong>${t('weekAllDone')}</strong>`
        : `<span>${t('nextWeekCheck')}</span><strong><span class="nowrap">${formatWeekday(next)} ·</span> <span class="nowrap">${countdownText(today, next)}</span></strong>`;
    }
  }

  // Before 2027 the home screen shows the countdown hourglass (not in the tour).
  const hourglass = today.getFullYear() < YEAR && !document.documentElement.classList.contains('touring');
  return `
  <section class="card top-card">
    <a class="jar-link" href="#/jar" aria-label="${hourglass ? t('jarStartsLabel') : t('openJarLabel', num(Math.min(day, DAYS_IN_YEAR)), num(DAYS_IN_YEAR))}">
      ${hourglass
        ? `<div class="jar-small" data-sand="${t('sandLabel')}">${sandJarSvg({ now: getNow(), label: t('sandLabel') })}</div>`
        : `<div class="jar-small">${jarSvg({ day, checkedIn })}</div>`}
      <span class="open-jar ${hourglass ? 'jar-starts' : ''}">${hourglass ? `<span>${t('jarStarts')}${icons.chevron}</span>` : `${t('openJar')} ${icons.chevron}`}</span>
    </a>
    <div class="top-info">
      ${main}
      <div class="checkin-box">${box}</div>
    </div>
  </section>`;
}

// ---- Goal cards -----------------------------------------------------------

export function goalDetail(goal) {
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

  return `<p class="meta">${goal.achieved ? t('yesnoAchieved') : t('yesnoMeta')}</p>`;
}

const checkIcon = `<svg class="done-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M7 12.5l3.2 3.2L17 9"/></svg>`;

// link: false for someone else's page, where the card only shows the goal.
// extra: more HTML at the bottom of the card.
export function goalCard(goal, { link = true, extra = '' } = {}) {
  const done = isComplete(goal);
  const tag = link ? 'a' : 'div';
  return `
  <${tag} class="card goal-card ${done ? 'is-complete' : ''} ${link ? '' : 'is-static'}" ${link ? `href="#/goal/${encodeURIComponent(goal.id)}"` : ''}>
    <div class="goal-head">
      <h3>${done ? checkIcon : ''}<bdi>${escapeHtml(goal.title)}</bdi>${done ? `<span class="visually-hidden"> (${t('completed')})</span>` : ''}</h3>
      <span class="category" style="color:${categoryColor(goal.category)}">${escapeHtml(categoryLabel(goal.category))}</span>
    </div>
    ${goalDetail(goal)}
    ${done && goal.completedAt ? `<p class="meta done-date">${t('achievedOn', dateFull(new Date(goal.completedAt)))}</p>` : ''}
    ${extra}
  </${tag}>`;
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
  // Finished goals move down into their own "Completed" list.
  const active = goals.filter((g) => !isComplete(g));
  const finished = goals.filter(isComplete);
  return `
  ${appHeader({ page: 'home' })}
  <div class="screen home">
    ${pageHeading(t('appName'))}

    <div class="home-layout">
      <div class="home-side">
        ${topCard(today, checkedIn)}
        ${shareBanner(today, goals)}
      </div>

      <div class="home-main">
        ${weekCard(goals, today)}
        ${friendsSection(today)}
        <div class="section-head">
          <h2>${t('yourGoals')}</h2>
          <a class="icon-btn" href="#/goal/new" aria-label="${t('addGoal')}" title="${t('addGoal')}">${icons.plus}</a>
        </div>

        <div class="goal-list">
          ${goals.length ? active.map((g) => goalCard(g)).join('') : emptyGoals()}
        </div>
        ${finished.length ? `
        <h2 class="done-heading">${t('completedHeading')}</h2>
        <div class="goal-list">${finished.map((g) => goalCard(g)).join('')}</div>` : ''}
      </div>
    </div>
  </div>`;
}

export function mountHome(root, today) {
  mountWeekButtons(root.querySelector('.week-card'));
  mountFriends(root, today);
}
