/*
  A goal's own page: "#/goal/<id>".

  Tapping a goal on the home screen opens this page to look at it: its
  category, title, progress, steps, why it matters and its dates. Nothing
  here can be changed by accident. The Edit button (pencil) at the top
  opens the form ("#/goal/<id>/edit"), where the goal can be changed and
  its progress updated.

  Underneath: the weekly check's year grid, with buttons for this week and
  last week (components/weekCheck.js).
*/
import { cheersOn, knownPerson, loadPeople } from '../lib/social.js';
import { openWeek } from '../lib/weeks.js';
import { rainClaps, takeCheerOpen, CLAP } from '../components/cheerRain.js';
import { getGoal, getStealCount, getUid, DEMO_GOAL_ID } from '../lib/store.js';
import { categoryColor, isComplete } from '../lib/goals.js';
import { goalDetail } from './home.js';
import { escapeHtml } from '../lib/html.js';
import { appHeader, pageHeading } from '../components/header.js';
import { t, num, categoryLabel, dateFull } from '../lib/i18n.js';
import { yearGrid, mountWeekButtons } from '../components/weekCheck.js';

const icons = {
  pencil: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>`,
  check: `<svg class="view-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M7 12.5l3.2 3.2L17 9"/></svg>`,
  open: `<svg class="view-open" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/></svg>`,
};

const KIND_LABEL = { yesno: 'viewKindYesno', number: 'viewKindNumber', steps: 'viewKindSteps' };

// The progress part: a bar for numbers, a checklist for steps, and
// "Achieved" or "Not achieved yet" for yes/no goals.
function progressPart(goal) {
  if (goal.kind === 'steps') {
    const items = goal.steps.map((s) => `
      <li class="${s.done ? 'is-done' : ''}">
        ${s.done ? icons.check : icons.open}
        <bdi>${escapeHtml(s.text)}</bdi>
        ${s.done ? `<span class="visually-hidden"> (${t('done')})</span>` : ''}
      </li>`).join('');
    const doneCount = goal.steps.filter((s) => s.done).length;
    return `
      <p class="meta">${t('stepsProgress', num(doneCount), num(goal.steps.length))}</p>
      <ol class="view-steps">${items}</ol>`;
  }
  if (goal.kind === 'number') return goalDetail(goal);
  return goal.achieved
    ? `<p class="view-status is-done">${icons.check}${t('viewAchieved')}</p>`
    : `<p class="view-status">${icons.open}${t('viewNotYet')}</p>`;
}

function notFound() {
  return `
  ${appHeader({ title: t('goal'), back: '#/home' })}
  <div class="screen">
    ${pageHeading(t('goal'))}
    <section class="card"><p class="meta">${t('goalGone')}</p></section>
  </div>`;
}

export function renderGoalView(id, today) {
  const goal = getGoal(id);
  if (!goal) return notFound();
  const done = isComplete(goal);
  const dates = [];
  if (goal.createdAt) dates.push(t('addedOn', dateFull(new Date(goal.createdAt))));
  if (done && goal.completedAt) dates.push(t('achievedOn', dateFull(new Date(goal.completedAt))));

  return `
  ${appHeader({ title: t('goal'), back: '#/home' })}
  <div class="screen goal-view">
    ${pageHeading(t('goal'))}
    <section class="card goal-view-card ${done ? 'is-complete' : ''}">
      <div class="view-top">
        <span class="category" style="color:${categoryColor(goal.category)}">${escapeHtml(categoryLabel(goal.category))}</span>
        <a class="edit-btn" href="#/goal/${encodeURIComponent(id)}/edit">${icons.pencil}<span>${t('editButton')}</span></a>
      </div>
      <h2 class="view-title"><bdi>${escapeHtml(goal.title)}</bdi></h2>
      <p class="meta view-kind">${t(KIND_LABEL[goal.kind] || 'viewKindYesno')}${done ? ` · ${t('completed')}` : ''}</p>
      <div class="view-progress">${progressPart(goal)}</div>
      ${getStealCount(id) ? `<p class="meta stolen-count">${t('stolenBy', getStealCount(id))}</p>` : ''}
      <p class="cheered-by" hidden></p>
      ${goal.why ? `
      <div class="view-why">
        <p class="label">${t('whyMatters')}</p>
        <p dir="auto">${escapeHtml(goal.why)}</p>
        <p class="meta">${t('onlyYou')}</p>
      </div>` : ''}
      ${dates.length ? `<p class="meta view-dates">${dates.join(' · ')}</p>` : ''}
    </section>
    ${id === DEMO_GOAL_ID ? '' : `<section class="card week-section" data-goal="${escapeHtml(id)}" ${yearGrid(goal, today) ? '' : 'hidden'}>${yearGrid(goal, today)}</section>`}
    <p class="meta view-hint">${t('viewHint')}</p>
  </div>`;
}

// The answer buttons redraw the year grid in place (the rest of the page
// stays as it is).
export function mountGoalView(root, today) {
  const section = root.querySelector('.week-section');
  if (section) showCheers(root, section.dataset.goal, today);
  mountWeekButtons(section, () => {
    const goal = getGoal(section.dataset.goal);
    if (goal) section.innerHTML = yearGrid(goal, today);
  });
}

// "Cheered by Saleh and 2 others": the cheers for the latest week someone
// cheered. Opening a cheer (bell or phone notification) also rains claps.
async function showCheers(root, goalId, today) {
  const opened = takeCheerOpen(goalId);
  if (opened) rainClaps();
  let cheers = [];
  try { cheers = await cheersOn(getUid(), goalId); } catch { return; }
  if (!cheers.length) return;
  // Only this week's cheers (the week that can be answered now): it starts
  // empty again each week.
  const week = openWeek(today);
  const from = cheers.filter((c) => c.n === week).map((c) => c.from);
  if (!from.length) return;
  await loadPeople(from);
  const names = from.map((u) => knownPerson(u)).filter(Boolean).map((p) => `<bdi>${escapeHtml(p.name)}</bdi>`);
  const el = root.querySelector('.cheered-by');
  if (!names.length || !el?.isConnected) return;
  el.innerHTML = `${CLAP}<span>${t('cheeredBy', names[0], names[1], names.length - 1)}</span>`;
  el.hidden = false;
  if (opened) el.classList.add('is-new');
}
