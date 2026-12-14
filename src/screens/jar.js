/*
  Full jar view: a big jar, 12 month chips, and the selected month's note.

  renderJar()  builds the HTML string.
  mountJar()   runs once the HTML is on the page and wires up the taps.
               Tapping a chip doesn't redraw the whole screen: it just
               updates the note card and the jar's highlight.
*/
import {
  YEAR, DAYS_IN_YEAR, MONTHS, dayOfYear, lastDayOfMonth,
  countdownText, formatMonthDay,
} from '../lib/dates.js';
import { jarSvg, MONTH_COLORS } from '../components/jar.js';
import { escapeHtml } from '../lib/html.js';

const back = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`;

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
function noteCard(m, today, checkedIn, notes) {
  const state = monthState(m, today, checkedIn);
  let body;
  if (state === 'done') {
    body = notes[m]
      ? `<p class="note-text">${escapeHtml(notes[m])}</p>`
      : `<p class="meta">No note this month.</p>`;
  } else if (state === 'current') {
    const end = lastDayOfMonth(YEAR, m);
    body = `<p class="meta">Check-in on ${formatMonthDay(end)}, ${countdownText(today, end).toLowerCase()}.</p>`;
  } else if (state === 'missed') {
    body = `<p class="meta">No check-in this month.</p>`;
  } else {
    body = `<p class="meta">This month hasn't started yet.</p>`;
  }
  return `<h3>${MONTHS[m]}</h3>${body}`;
}

const HINT = `<p class="meta">Choose a month to see its layer and read its note.</p>`;

export function renderJar({ today, checkedIn, notes, testMode }) {
  const day = Math.min(dayOfYear(today), DAYS_IN_YEAR);

  const chips = MONTHS.map((name, m) => {
    const state = monthState(m, today, checkedIn);
    const color = state === 'done' ? MONTH_COLORS[m] : '';
    return `
      <button class="chip is-${state}" data-month="${m}" aria-pressed="false"
              ${state === 'future' ? 'disabled' : ''} aria-label="${name}">
        <span class="dot" ${color ? `style="background:${color}"` : ''}></span>
        ${name.slice(0, 3)}
      </button>`;
  }).join('');

  // ?test in the URL shows a slider to scrub through the year.
  const slider = testMode ? `
    <label class="test-slider">
      <span>Test: day <output id="test-day">${dayOfYear(today)}</output></span>
      <input type="range" min="0" max="${DAYS_IN_YEAR}" value="${Math.min(dayOfYear(today), DAYS_IN_YEAR)}" id="test-range">
    </label>` : '';

  return `
  <div class="screen jar-screen">
    <header class="app-bar">
      <a class="icon-btn" href="#/home" aria-label="Back to home">${back}</a>
      <h1>Your jar</h1>
      <span class="app-bar-spacer"></span>
    </header>

    <div class="jar-layout">
      <div class="jar-side">
        <div class="jar-big">${jarSvg({ day, checkedIn, label: `Jar with ${day} of ${DAYS_IN_YEAR} marbles` })}</div>
        <p class="jar-count">${day} of ${DAYS_IN_YEAR} marbles</p>
      </div>

      <div class="jar-panel">
        <div class="chips" role="group" aria-label="Months">${chips}</div>
        <section class="card note-card" aria-live="polite">${HINT}</section>
        ${slider}
      </div>
    </div>
  </div>`;
}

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
    card.innerHTML = wasOn ? HINT : noteCard(m, ctx.today, ctx.checkedIn, ctx.notes);
  });

  const range = root.querySelector('#test-range');
  if (range) {
    // While dragging: redraw only the jar and the count, so it stays smooth.
    range.addEventListener('input', () => {
      const n = Number(range.value);
      const c = ctxForDay(n);
      root.querySelector('#test-day').textContent = n;
      jar.innerHTML = jarSvg({ day: n, checkedIn: c.checkedIn });
      root.querySelector('.jar-count').textContent = `${n} of ${DAYS_IN_YEAR} marbles`;
    });
    // When let go: redraw the whole screen so the chips and note match too.
    range.addEventListener('change', () => onTestDay(Number(range.value)));
  }
}
