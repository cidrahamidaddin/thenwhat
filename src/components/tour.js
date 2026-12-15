/*
  "How it works": a short trailer that plays by itself the first time
  someone opens the app (and again from the account page).

  It walks through the real app, not pictures of it. Each step:
    1. goes to a screen (by changing the address, like a tap would)
    2. zooms into one box on it: the page grows a little around that box
       and everything else gets darker (the "spotlight")
    3. types a short explanation, letter by letter
    4. if the step leads somewhere, an arrow points at the button, a tap
       circle appears on it, and the next screen opens, without the
       person touching anything

  Nothing is saved or changed: it only visits screens. "Skip" (or the Esc
  key) ends it at any time; tapping the text box skips the wait.

  How the zoom works: #app gets transform: scale(1.08) with its
  transform-origin on the box's center. Scaling around a point keeps that
  point still, so the box stays where it is and grows; the rest of the
  page grows away from it. The spotlight is an empty box with a huge
  shadow around it (box-shadow: 0 0 0 200vmax): the shadow is the dark
  layer, and the box itself is the hole you see through.
*/
import { t, num } from '../lib/i18n.js';
import { opensOn } from '../screens/letter.js';

const SEEN = 'thenwhat.tourSeen';
const ZOOM = 1.08;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The first visible element of a list of selectors (some buttons only
// show on phones, others only on laptops).
function find(selectors) {
  for (const sel of [].concat(selectors)) {
    const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length);
    if (el) return el;
  }
  return null;
}
const letterInBar = '.topbar a[href="#/letter"]';

// The trailer. `spot`: the box to zoom into. `tap`: the button the arrow
// points at, then "taps" to open the next screen. `when`: skip the step
// if it returns false.
const STEPS = [
  { go: '#/home', spot: '.top-card .jar-link', text: 'tourJar', tap: '.top-card .open-jar' },
  { spot: '.jar-screen .chips', text: 'tourMonths' },
  { go: '#/home', spot: '.home .section-head', text: 'tourAdd', tap: '.home .section-head .icon-btn' },
  { spot: '.goal-form .segmented', text: 'tourKinds' },
  { spot: '.editor-import', text: 'tourImport' },
  { go: '#/home', spot: '.topbar-profile', text: 'tourAccount', tap: '.topbar-profile' },
  { spot: '.menu-row[href="#/share"]', text: 'tourShare' },
  // Phones: the letter is on the account page. Laptops: in the top bar.
  { spot: ['.menu-row[href="#/letter"]', letterInBar], text: 'tourLetterLink', tap: ['.menu-row[href="#/letter"]', letterInBar] },
  { spot: ['.letter-screen .paper', '.letter-screen .envelope'], text: 'tourLetter', arg: opensOn },
  { go: '#/home', end: true },
];

let running = false;

// Play it by itself only once per device, for a new account (the server
// says it has no goals). Not during automatic tests, unless ?tour is added.
export function shouldAutoStart(brandNew) {
  const params = new URLSearchParams(location.search);
  if (params.has('emulator') && !params.has('tour')) return false;
  return !running && brandNew && !localStorage.getItem(SEEN);
}

export async function startTour() {
  if (running) return;
  running = true;
  localStorage.setItem(SEEN, '1');

  const app = document.getElementById('app');
  const layer = document.createElement('div');
  layer.className = 'tour';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', t('tourTitle'));
  layer.innerHTML = `
    <div class="tour-spot"></div>
    <svg class="tour-arrow" viewBox="0 0 40 56" aria-hidden="true"><path d="M20 52V6M6 20L20 6l14 14"/></svg>
    <div class="tour-tap" aria-hidden="true"></div>
    <div class="tour-card">
      <p class="tour-text" aria-hidden="true"></p>
      <p class="visually-hidden tour-said" aria-live="polite"></p>
      <div class="tour-actions">
        <span class="tour-count"></span>
        <button type="button" class="tour-skip">${t('tourSkip')}</button>
      </div>
    </div>`;
  document.body.append(layer);
  // The zoom makes the page a little wider than the screen. Don't let it
  // scroll sideways (in Arabic it otherwise slides the whole page over).
  document.documentElement.classList.add('touring');
  const spot = layer.querySelector('.tour-spot');
  const arrow = layer.querySelector('.tour-arrow');
  const tap = layer.querySelector('.tour-tap');
  const card = layer.querySelector('.tour-card');
  const text = layer.querySelector('.tour-text');
  const said = layer.querySelector('.tour-said');
  const count = layer.querySelector('.tour-count');
  const skipBtn = layer.querySelector('.tour-skip');

  // Ending early: every wait below checks `stopped`.
  let stopped = false;
  let hurry = null; // resolves the current wait when the text box is tapped
  const stop = () => { stopped = true; hurry?.(); };
  skipBtn.addEventListener('click', stop);
  card.addEventListener('click', (e) => { if (e.target !== skipBtn) hurry?.(); });
  const onKey = (e) => { if (e.key === 'Escape') stop(); };
  document.addEventListener('keydown', onKey);
  skipBtn.focus();

  // A wait that a tap on the text box (or Skip) cuts short.
  const wait = (ms) => new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() { clearTimeout(timer); hurry = null; resolve(); }
    hurry = done;
  });

  // Change screens like a tap would. replace() instead of a normal link,
  // so the trailer's screens don't pile up behind the back button.
  async function goTo(hash) {
    if (location.hash !== hash) location.replace(hash);
    await sleep(60);
  }

  // Wait (up to 3 s) for a screen to draw the element.
  async function waitFor(selectors) {
    for (let i = 0; i < 60; i++) {
      const el = find(selectors);
      if (el) return el;
      await sleep(50);
    }
    return null;
  }

  function zoomOut() {
    app.style.transform = '';
  }

  // Zoom into an element and move the spotlight onto it.
  function focus(el) {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    zoomOut();
    const r = el.getBoundingClientRect();   // where it is at normal size
    const a = app.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const z = reducedMotion() ? 1 : ZOOM;
    app.style.transformOrigin = `${cx - a.left}px ${cy - a.top}px`;
    app.style.transform = `scale(${z})`;
    // The center stays put; the size grows by z. Plus 8px of breathing room.
    const w = r.width * z + 16;
    const h = r.height * z + 16;
    const box = { left: cx - w / 2, top: cy - h / 2, width: w, height: h };
    Object.assign(spot.style, {
      left: box.left + 'px', top: box.top + 'px', width: w + 'px', height: h + 'px',
    });
    spot.classList.remove('full');
    return box;
  }

  // Put the text box under the spotlight if there's room, else above it.
  function placeCard(box) {
    card.classList.remove('centered');
    const gap = 70; // room for the arrow
    const below = box.top + box.height + gap;
    const cardH = card.offsetHeight || 150;
    if (below + cardH < innerHeight - 12) {
      card.style.top = below + 'px';
      card.style.bottom = '';
    } else {
      card.style.top = Math.max(12, box.top - gap - cardH) + 'px';
      card.style.bottom = '';
    }
  }

  // Type the text one letter at a time. Screen readers get it all at once.
  async function type(str) {
    said.textContent = str;
    if (reducedMotion()) { text.textContent = str; return; }
    text.textContent = '';
    let cut = false;
    const prev = hurry;
    hurry = () => { cut = true; };
    for (let i = 1; i <= str.length && !cut && !stopped; i++) {
      text.textContent = str.slice(0, i);
      await sleep(str[i - 1] === ' ' ? 15 : 22);
    }
    text.textContent = str;
    hurry = prev;
  }

  // The arrow appears next to the button and points at it, then a tap
  // circle shows on the button.
  async function pointAndTap(el, box) {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const cardIsBelow = parseFloat(card.style.top) > box.top;
    arrow.classList.toggle('down', !cardIsBelow);
    arrow.style.left = x - 20 + 'px';
    arrow.style.top = (cardIsBelow ? r.bottom + 6 : r.top - 62) + 'px';
    arrow.classList.add('show');
    await wait(900);
    if (stopped) return;
    tap.style.left = x - 24 + 'px';
    tap.style.top = r.top + r.height / 2 - 24 + 'px';
    tap.classList.remove('go');
    void tap.offsetWidth; // restart the animation
    tap.classList.add('go');
    await sleep(450);
    arrow.classList.remove('show');
  }

  const steps = STEPS.filter((s) => !s.end);
  try {
    spot.classList.add('full');
    for (const [i, step] of STEPS.entries()) {
      if (stopped) break;
      if (step.go) await goTo(step.go);
      if (step.end) break;

      const el = await waitFor(step.spot);
      if (!el) continue;
      count.textContent = t('tourCount', num(i + 1), num(steps.length));
      text.textContent = '';
      const box = focus(el);
      await sleep(reducedMotion() ? 50 : 450); // let the zoom finish
      placeCard(box);
      card.classList.add('show');
      const words = t(step.text, step.arg?.());
      await type(words);
      if (stopped) break;

      if (step.tap) {
        await wait(600 + words.length * 14);
        if (stopped) break;
        const target = find(step.tap);
        if (target) {
          await pointAndTap(target, box);
          if (stopped) break;
          zoomOut();
          location.replace(target.closest('[href]').getAttribute('href'));
          await sleep(250);
        }
      } else {
        await wait(1000 + words.length * 22);
      }
    }

    // The last card: in the middle, with a button instead of Skip.
    if (!stopped) {
      await goTo('#/home');
      zoomOut();
      spot.classList.add('full');
      card.classList.add('centered', 'show');
      card.style.top = '';
      count.textContent = '';
      skipBtn.textContent = t('tourDone');
      skipBtn.classList.add('btn-primary');
      await type(t('tourEnd'));
      skipBtn.focus();
      await new Promise((resolve) => skipBtn.addEventListener('click', resolve, { once: true }));
    }
  } finally {
    zoomOut();
    app.style.transformOrigin = '';
    document.removeEventListener('keydown', onKey);
    document.documentElement.classList.remove('touring');
    layer.classList.add('leaving');
    await goTo('#/home');
    await sleep(reducedMotion() ? 0 : 250);
    layer.remove();
    running = false;
  }
}
