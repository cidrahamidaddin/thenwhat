/*
  Full jar view: a big jar, 12 month chips, and the selected month's note.

  renderJar()  builds the HTML string.
  mountJar()   runs once the HTML is on the page and wires up the taps.
               Tapping a chip doesn't redraw the whole screen: it just
               updates the note card and the jar's highlight.
*/
import {
  YEAR, DAYS_IN_YEAR, dayOfYear,
} from '../lib/dates.js';
import { jarSvg, MONTH_COLORS } from '../components/jar.js';
import { monthNoteArea, openMonthNote } from '../components/monthNote.js';
import { tourRunning } from '../components/tour.js';
import { escapeHtml } from '../lib/html.js';
import { appHeader, pageHeading } from '../components/header.js';
import { t, num, monthName, monthShort } from '../lib/i18n.js';


// What state is a month in, on a given day?
//  done:    check-in saved (has its color)
//  current: this month, check-in still to come (gray marbles)
//  missed:  the month ended but no check-in was saved (gray marbles)
//  future:  hasn't started yet (no marbles)
function monthState(m, today, checkedIn) {
  if (checkedIn.has(m)) return 'done';
  if (today.getFullYear() < YEAR) return 'future';
  if (today.getFullYear() > YEAR) return 'missed';
  if (m === today.getMonth()) return 'current';
  return m < today.getMonth() ? 'missed' : 'future';
}

// The text in the note card under the chips.
// A month lights up once any of its weeks has a weekly answer (weeks.js).
// Its note can be added or changed here, for a month that's lit or over
// (in the tour's pretend year, the sample notes are only shown).
function noteCard(m, today, checkedIn, notes) {
  const state = monthState(m, today, checkedIn);
  const editable = !tourRunning();
  let body;
  if (state === 'done') {
    body = editable ? monthNoteArea(m)
      : notes[m] ? `<p class="note-text" dir="auto">${escapeHtml(notes[m])}</p>` : `<p class="meta">${t('noNote')}</p>`;
  } else if (state === 'current') {
    body = `<p class="meta">${t('monthLightsUp', monthName(m))}</p>`;
  } else if (state === 'missed') {
    body = `<p class="meta">${t('noCheckIn')}</p>${editable ? monthNoteArea(m) : ''}`;
  } else {
    body = `<p class="meta">${t('notStarted')}</p>`;
  }
  return `<h3>${monthName(m)}</h3>${body}`;
}

// A function, so it's in the language that's active when it's shown.
const hint = () => `<p class="meta">${t('jarHint')}</p>`;

export function renderJar({ today, checkedIn, notes, testMode }) {
  const day = Math.min(dayOfYear(today), DAYS_IN_YEAR);

  const chips = Array.from({ length: 12 }, (_, m) => {
    const name = monthName(m);
    const state = monthState(m, today, checkedIn);
    const color = state === 'done' ? MONTH_COLORS[m] : '';
    return `
      <button class="chip is-${state}" data-month="${m}" aria-pressed="false"
              ${state === 'future' ? 'disabled' : ''} aria-label="${name}">
        <span class="dot" ${color ? `style="background:${color}"` : ''}></span>
        ${monthShort(m)}
      </button>`;
  }).join('');

  // ?test in the URL shows a slider to scrub through the year.
  const slider = testMode ? `
    <label class="test-slider">
      <span>Test: day <output id="test-day">${dayOfYear(today)}</output></span>
      <input type="range" min="0" max="${DAYS_IN_YEAR}" value="${Math.min(dayOfYear(today), DAYS_IN_YEAR)}" id="test-range">
    </label>` : '';

  return `
  ${appHeader({ page: 'jar', title: t('yourJar'), back: '#/home' })}
  <div class="screen jar-screen">
    ${pageHeading(t('yourJar'))}

    <div class="jar-layout">
      <div class="jar-side">
        <div class="jar-big">${jarSvg({ day, checkedIn, label: t('jarLabel', num(day), num(DAYS_IN_YEAR)) })}</div>
        <p class="jar-count">${t('jarCount', num(day), num(DAYS_IN_YEAR))}</p>
      </div>

      <div class="jar-panel">
        <div class="chips" role="group" aria-label="${t('months')}">${chips}</div>
        <section class="card note-card" aria-live="polite">${hint()}</section>
        ${slider}
      </div>
    </div>
  </div>`;
}

// The month you chose, kept while the app is open: the screen is drawn
// again when your data changes (an answer from another device), and the
// choice shouldn't disappear then.
let chosen = null;

export function mountJar(root, ctx, { ctxForDay, onTestDay }) {
  const jar = root.querySelector('.jar-big');
  const card = root.querySelector('.note-card');

  // One listener on the chip group handles every chip ("event delegation").
  root.querySelector('.chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip || chip.disabled) return;
    const m = Number(chip.dataset.month);
    // Tapping the selected chip again clears the selection (whole jar bright).
    const wasOn = chip.getAttribute('aria-pressed') === 'true';
    root.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', !wasOn && c === chip));
    jar.className = wasOn ? 'jar-big' : `jar-big focus-${m}`;
    card.innerHTML = wasOn ? hint() : noteCard(m, ctx.today, ctx.checkedIn, ctx.notes);
    chosen = wasOn ? null : m;
  });
  // Drawn again: choose the same month again.
  const again = chosen !== null && !tourRunning() && root.querySelector(`.chip[data-month="${chosen}"]:not(:disabled)`);
  if (again) {
    again.setAttribute('aria-pressed', 'true');
    jar.className = `jar-big focus-${chosen}`;
    card.innerHTML = noteCard(chosen, ctx.today, ctx.checkedIn, ctx.notes);
  }

  // "+ Add a note" / "Edit" on a month's note.
  card.addEventListener('click', (e) => {
    const btn = e.target.closest('.month-note-btn');
    if (!btn) return;
    const m = Number(btn.dataset.month);
    openMonthNote(btn, () => { card.innerHTML = noteCard(m, ctx.today, ctx.checkedIn, ctx.notes); });
  });

  const range = root.querySelector('#test-range');
  if (range) {
    // While dragging: redraw only the jar and the count, so it stays smooth.
    range.addEventListener('input', () => {
      const n = Number(range.value);
      const c = ctxForDay(n);
      root.querySelector('#test-day').textContent = n;
      jar.innerHTML = jarSvg({ day: n, checkedIn: c.checkedIn });
      root.querySelector('.jar-count').textContent = t('jarCount', num(n), num(DAYS_IN_YEAR));
    });
    // When let go: redraw the whole screen so the chips and note match too.
    range.addEventListener('change', () => onTestDay(Number(range.value)));
  }
}
