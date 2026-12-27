/*
  The countdown to 2027, live.

  startSandClock(getNow, onNewYear)
    Every 30 seconds, redraws every sand jar on the screen (the elements
    with data-sand) and their "3 days, 14 hours" text (data-sand-text).
    When midnight on Jan 1 passes while the app is open, calls onNewYear().

  celebrate()
    The midnight moment: the last grains run through, the hourglass turns
    over and becomes the jar, and a marble drops in: "2027 · Day 1". Shown once (when it happens live, or
    the first time the app is opened in the first week of January).
*/
import { YEAR } from '../lib/dates.js';
import { jarSvg, sandJarSvg, SAND_START, SAND_END } from './jar.js';
import { t, num } from '../lib/i18n.js';

const SEEN = 'thenwhat.newYearSeen';

// "3 days, 14 hours" until 2027
export function sandText(now) {
  const hours = Math.max(0, Math.ceil((SAND_END - now) / 3_600_000));
  return t('sandCount', Math.floor(hours / 24), hours % 24, num(YEAR));
}

export function startSandClock(getNow, onNewYear) {
  let before = getNow() < SAND_END;
  const tick = () => {
    const now = getNow();
    document.querySelectorAll('[data-sand]').forEach((el) => {
      el.innerHTML = sandJarSvg({ now, label: el.dataset.sand });
    });
    document.querySelectorAll('[data-sand-text]').forEach((el) => { el.textContent = sandText(now); });
    if (before && now >= SAND_END) { before = false; onNewYear(); }
  };
  setInterval(tick, 30_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  // Right on midnight too, not up to 30 s late.
  const wait = SAND_END - getNow();
  if (wait > 0 && wait < 2 ** 31 - 1) setTimeout(tick, wait + 50);
}

// Should the moment be shown now? Once, in the first week of 2027.
export function newYearDue(now) {
  try { if (localStorage.getItem(SEEN)) return false; } catch { /* ignore */ }
  return now >= SAND_END && now < new Date(YEAR, 0, 8);
}

export function celebrate() {
  if (document.querySelector('.newyear')) return;
  try { localStorage.setItem(SEEN, '1'); } catch { /* ignore */ }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div');
  el.className = 'newyear';
  el.setAttribute('role', 'status');
  // The time when the sand is at f (1 full, 0 empty), to draw it draining.
  const at_ = (f) => new Date(SAND_END - f * (SAND_END - SAND_START));
  el.innerHTML = `
    <div class="newyear-card">
      <div class="newyear-jar">${calm ? jarSvg({ day: 1, checkedIn: new Set() }) : sandJarSvg({ now: at_(0.14) })}</div>
      <p class="newyear-year">${num(YEAR)}</p>
      <p class="newyear-text">${t('newYearText')}</p>
      <p class="meta newyear-tap">${t('tapToContinue')}</p>
    </div>`;
  document.body.append(el);
  const jar = el.querySelector('.newyear-jar');
  const timers = [];
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  requestAnimationFrame(() => el.classList.add('in'));
  if (calm) el.classList.add('words');
  else {
    // The last of the sand runs through, the hourglass turns over, and it
    // becomes the jar, with Day 1's marble dropping in.
    for (let i = 1; i <= 16; i++) at(150 + i * 55, () => { jar.innerHTML = sandJarSvg({ now: at_(0.14 * (1 - i / 16)) }); });
    at(1150, () => jar.classList.add('flip'));
    at(1950, () => { jar.classList.remove('flip'); jar.innerHTML = jarSvg({ day: 1, checkedIn: new Set() }); jar.classList.add('drop'); });
    at(2700, () => el.classList.add('words'));
  }
  const close = () => {
    timers.forEach(clearTimeout);
    el.classList.remove('in');
    setTimeout(() => el.remove(), 350);
  };
  el.addEventListener('click', close);
  at(calm ? 5000 : 7000, close);
}
