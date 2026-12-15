/*
  "How it works": a guided trailer that plays by itself the first time
  someone opens the app (and again from the account page).

  It walks through the real app, not pictures of it. After a welcome card,
  each step:
    1. goes to a screen (by changing the address, like a tap would)
    2. zooms into one box on it: the page grows a little around that box
       and everything else gets darker (the "spotlight")
    3. types a short explanation, letter by letter (and sometimes types
       into the form too, like "Read 12 books")
    4. waits long enough to read it (the thin bar shows how long), then
       goes on by itself. "Next" goes on straight away.
    5. if the step does something, an arrow points at the button, a tap
       circle appears on it, and the button is pressed for you

  Nothing is saved: the goal it fills in is never added, and the jar it
  shows is a pretend August (see setDemoDate). "Skip" or Esc ends it.

  How the zoom works: #app gets transform: scale(z) with its
  transform-origin on the box's center. Scaling around a point keeps that
  point still, so the box stays where it is and grows. The spotlight is an
  empty box with a huge shadow around it (box-shadow: 0 0 0 200vmax): the
  shadow is the dark layer, and the box itself is the hole you see through.
*/
import { t, num, getLang } from '../lib/i18n.js';
import { opensOn } from '../screens/letter.js';
import { YEAR } from '../lib/dates.js';

const SEEN = 'thenwhat.tourSeen';
const MAX_ZOOM = 1.06;
const MARGIN = 10; // the spotlight stays this far inside the screen
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// main.js hands us a way to show the app on another day (the pretend
// August) and to redraw the screen.
let setDemoDate = () => {};
let redraw = () => {};
export function configureTour(options) {
  ({ setDemoDate, redraw } = options);
}

// The first visible element of a list of selectors (some buttons only
// show on phones, others only on laptops).
function find(selectors) {
  for (const sel of [].concat(selectors)) {
    const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length);
    if (el) return el;
  }
  return null;
}
const letterLink = ['.menu-row[href="#/letter"]', '.topbar a[href="#/letter"]'];
const kind = (k) => `.goal-form .seg:has(input[value="${k}"])`;
const field = (name) => `.goal-form .field:has([name="${name}"])`;

// Example text typed into the goal form, in the app's language.
const EXAMPLE = {
  en: { title: 'Read 12 books', target: '12', unit: 'books' },
  ar: { title: 'قراءة ١٢ كتابًا', target: '١٢', unit: 'كتب' },
};

/*
  The steps. Each one can have:
    go         a screen to open first (quietly, no arrow)
    before     something to do before the step starts
    when       skip the step if this returns false
    spot       the box to zoom into (extra: a second box to include)
    text       what to say (an i18n key)
    fill       form fields to type the example into, after the explanation
    tap        a button the arrow points at and presses, at the end
    beforeTap  something to do just before pressing it
*/
const STEPS = [
  // Home
  { go: '#/home', spot: '.top-card .top-info', text: 'tourHome' },
  { spot: '.top-card .jar-link', text: 'tourJar', tap: '.top-card .open-jar',
    beforeTap: () => setDemoDate(new Date(YEAR, 7, 20)) },

  // The jar, on a pretend August 20, so it has marbles and notes
  { spot: '.jar-screen .jar-big', text: 'tourJarFull' },
  { spot: '.jar-screen .chips', text: 'tourMonths', tap: '.chip[data-month="2"]' },
  { spot: '.jar-screen .note-card', text: 'tourNote' },
  { spot: '.jar-screen .jar-big', text: 'tourLayer', tap: '.chip[data-month="6"]' },
  { spot: '.jar-screen .note-card', text: 'tourNoteJuly' },

  // Adding a goal
  { go: '#/home', before: () => setDemoDate(null), spot: '.home .section-head', text: 'tourAdd',
    tap: '.home .section-head .icon-btn' },
  { spot: field('title'), text: 'tourTitleField', fill: { title: 'title' } },
  { spot: '.goal-form .segmented', text: 'tourKinds', tap: kind('yesno') },
  { spot: '.goal-form fieldset.field', extra: '.goal-form [data-kind="yesno"]', text: 'tourYesno', tap: kind('number') },
  { spot: '.goal-form [data-kind="number"]', text: 'tourNumber', fill: { target: 'target', unit: 'unit' }, tap: kind('steps') },
  { spot: '.goal-form [data-kind="steps"]', text: 'tourSteps' },
  { spot: field('category'), extra: '.goal-form .picker', text: 'tourCategory' },
  { spot: field('why'), text: 'tourWhy' },
  { spot: '.goal-form .btn-primary', text: 'tourSave' },
  { spot: '.goal-form .delete-note', text: 'tourDelete' },
  { spot: '.editor-import', text: 'tourImport' },

  // Account page, sharing, the letter
  { go: '#/home', spot: '.topbar-profile', text: 'tourAccount', tap: '.topbar-profile' },
  { spot: '.menu-row[href="#/share"]', text: 'tourShare' },
  { spot: letterLink, text: 'tourLetterLink', tap: letterLink, longPoint: true },
  { when: () => find('.letter-screen .paper'), spot: '.letter-screen .paper', text: 'tourLetter' },
  { when: () => find('.letter-screen .btn-seal'), spot: '.letter-screen .btn-seal', text: 'tourSeal' },
  { when: () => find('.letter-screen .envelope'), spot: '.letter-screen .envelope', text: 'tourSealed' },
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
    <div class="tour-spot full"></div>
    <svg class="tour-arrow" viewBox="0 0 40 56" aria-hidden="true"><path d="M20 52V6M6 20L20 6l14 14"/></svg>
    <div class="tour-tap" aria-hidden="true"></div>
    <div class="tour-card">
      <h2 class="tour-heading" hidden></h2>
      <p class="tour-text" aria-hidden="true"></p>
      <p class="visually-hidden tour-said" aria-live="polite"></p>
      <div class="tour-actions">
        <button type="button" class="tour-skip">${t('tourSkip')}</button>
        <span class="tour-count"></span>
        <button type="button" class="tour-next">${t('tourNext')}</button>
      </div>
      <div class="tour-timer"><span></span></div>
    </div>`;
  document.body.append(layer);
  // The zoom makes the page a little wider than the screen. Don't let it
  // scroll sideways (in Arabic it otherwise slides the whole page over).
  document.documentElement.classList.add('touring');

  const $ = (sel) => layer.querySelector(sel);
  const spot = $('.tour-spot');
  const arrow = $('.tour-arrow');
  const tap = $('.tour-tap');
  const card = $('.tour-card');
  const heading = $('.tour-heading');
  const text = $('.tour-text');
  const said = $('.tour-said');
  const count = $('.tour-count');
  const skipBtn = $('.tour-skip');
  const nextBtn = $('.tour-next');
  const timer = $('.tour-timer span');

  // Ending early: every wait below checks `stopped`.
  let stopped = false;
  let hurry = null; // set during a wait; Next (or a tap on the card) calls it
  const stop = () => { stopped = true; hurry?.(); };
  skipBtn.addEventListener('click', stop);
  nextBtn.addEventListener('click', () => hurry?.());
  card.addEventListener('click', (e) => { if (!e.target.closest('button')) hurry?.(); });
  const onKey = (e) => {
    if (e.key === 'Escape') stop();
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') hurry?.();
  };
  document.addEventListener('keydown', onKey);

  // A wait that Next (or Skip) cuts short. With `show`, the thin bar at
  // the bottom of the card counts it down.
  const wait = (ms, show = false) => new Promise((resolve) => {
    if (show) {
      timer.style.transition = 'none';
      timer.style.transform = 'scaleX(1)';
      void timer.offsetWidth; // apply the reset before starting the countdown
      timer.style.transition = `transform ${ms}ms linear`;
      timer.style.transform = 'scaleX(0)';
    }
    const id = setTimeout(done, ms);
    function done() { clearTimeout(id); hurry = null; resolve(); }
    hurry = done;
  });

  // Change screens like a tap would. replace() instead of a normal link,
  // so the trailer's screens don't pile up behind the back button.
  async function goTo(hash) {
    if (location.hash !== hash) location.replace(hash);
    await sleep(80);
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

  const zoomOut = () => { app.style.transform = ''; };
  // Zoom back out smoothly, and wait until the page has stopped moving:
  // measuring a box while the page is still shrinking gives the wrong
  // place (that's what made the frames miss their boxes on iPhone).
  async function unzoom() {
    if (!app.style.transform) return;
    zoomOut();
    await sleep(reducedMotion() ? 0 : 480);
  }
  const inTopBar = (el) => !!document.querySelector('.topbar')?.contains(el);

  // The area two elements cover together (e.g. the kind buttons and the
  // checkbox under them).
  function areaOf(el, extra) {
    const r = el.getBoundingClientRect();
    const x = extra && find(extra);
    if (!x) return r;
    const e = x.getBoundingClientRect();
    const left = Math.min(r.left, e.left), top = Math.min(r.top, e.top);
    const right = Math.max(r.right, e.right), bottom = Math.max(r.bottom, e.bottom);
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  // Scroll so the box sits in the upper part of the screen, clear of the
  // top bar, leaving room for the text card under it.
  function scrollToShow(el, extra) {
    zoomOut();
    if (inTopBar(el)) { window.scrollTo(0, 0); return; }
    const bar = document.querySelector('.topbar');
    const barH = bar ? bar.getBoundingClientRect().height : 0;
    const r = areaOf(el, extra);
    const room = innerHeight - barH;
    // Small boxes: centered at 35% of the space under the bar.
    // Tall ones: their top just under the bar.
    const wanted = r.height < room * 0.4 ? barH + room * 0.35 - r.height / 2 : barH + 20;
    window.scrollBy(0, r.top - wanted);
  }

  // Zoom into the box and move the spotlight onto it.
  function focus(el, extra) {
    // Measure the page at its normal size: switch the zoom animation off
    // for a moment, so the page is really back to normal right now.
    app.style.transition = 'none';
    zoomOut();
    void app.offsetWidth; // apply it now
    scrollToShow(el, extra);
    const r = areaOf(el, extra);
    const a = app.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const pad = 8;
    // Zoom less for wide boxes, so the box still fits on the screen.
    let z = Math.min(MAX_ZOOM, (innerWidth - 2 * MARGIN - 2 * pad) / r.width);
    if (z < 1 || reducedMotion() || inTopBar(el)) z = 1;
    app.style.transformOrigin = `${cx - a.left}px ${cy - a.top}px`;
    app.style.transition = '';
    void app.offsetWidth;
    app.style.transform = z === 1 ? '' : `scale(${z})`;

    // The center stays put and the size grows by z. Then keep the whole
    // spotlight inside the screen.
    const left = Math.max(MARGIN, cx - (r.width * z) / 2 - pad);
    const top = Math.max(MARGIN, cy - (r.height * z) / 2 - pad);
    const right = Math.min(innerWidth - MARGIN, cx + (r.width * z) / 2 + pad);
    const bottom = Math.min(innerHeight - MARGIN, cy + (r.height * z) / 2 + pad);
    const box = { left, top, width: right - left, height: bottom - top };
    Object.assign(spot.style, {
      left: left + 'px', top: top + 'px', width: box.width + 'px', height: box.height + 'px',
    });
    spot.classList.remove('full');
    return box;
  }

  // The text card goes under the spotlight if there's room, else above it,
  // else beside it (wide screens), else at the bottom of the screen.
  function placeCard(box) {
    card.classList.remove('centered', 'side');
    card.style.left = '';
    card.style.width = '';
    const gap = 64; // room for the arrow
    const cardH = card.offsetHeight || 170;
    const cardW = card.offsetWidth || 380;
    const below = box.top + box.height + gap;
    const right = box.left + box.width;
    const roomRight = innerWidth - right - 64;
    const roomLeft = box.left - 64;
    let top;
    if (below + cardH < innerHeight - 12) top = below;
    else if (box.top - gap - cardH > 12) top = box.top - gap - cardH;
    else if (Math.max(roomRight, roomLeft) >= 260) {
      // Beside it, narrower if needed.
      const w = Math.min(cardW, Math.max(roomRight, roomLeft));
      card.classList.add('side');
      card.style.width = w + 'px';
      card.style.left = (roomRight >= roomLeft ? right + 32 : box.left - 32 - w) + 'px';
      top = Math.min(Math.max(12, box.top + box.height / 2 - card.offsetHeight / 2), innerHeight - card.offsetHeight - 12);
    } else {
      // No room anywhere (a tall box on a small screen): card at the
      // bottom, and the spotlight shows only the top part of the box.
      top = innerHeight - cardH - 16;
      const maxH = top - 20 - box.top;
      if (maxH > 80 && box.height > maxH) spot.style.height = maxH + 'px';
    }
    card.style.top = top + 'px';
  }

  // Type the text one letter at a time. Screen readers get it all at once.
  // Next finishes the typing straight away.
  async function type(str) {
    said.textContent = str;
    if (reducedMotion()) { text.textContent = str; return; }
    let cut = false;
    hurry = () => { cut = true; };
    for (let i = 1; i <= str.length && !cut && !stopped; i++) {
      text.textContent = str.slice(0, i);
      await sleep(str[i - 1] === ' ' ? 18 : 26);
    }
    text.textContent = str;
    hurry = null;
  }

  // Type into a form field, like a person would.
  async function typeInto(input, value) {
    input.value = '';
    for (const ch of value) {
      if (stopped) return;
      input.value += ch;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(reducedMotion() ? 0 : 80);
    }
  }

  // Before a tap: the spotlight moves onto the button, the arrow appears
  // in the gap between the button and the text card and points at it,
  // then a tap circle shows on the button.
  async function pointAndTap(el, long) {
    await unzoom();
    const box = focus(el);
    await sleep(reducedMotion() ? 50 : 500);
    placeCard(box);
    const r = el.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const x = r.left + r.width / 2;
    // Below the button if the card is below it (or there's no room above).
    const below = c.top >= r.bottom || (c.bottom > r.top && r.top < 80);
    arrow.classList.toggle('down', !below);
    arrow.style.left = x - 20 + 'px';
    arrow.style.top = (below ? r.bottom + 4 : r.top - 60) + 'px';
    arrow.classList.add('show');
    await wait(long ? 2400 : 1600);
    if (stopped) return;
    tap.style.left = x - 24 + 'px';
    tap.style.top = r.top + r.height / 2 - 24 + 'px';
    tap.classList.remove('go');
    void tap.offsetWidth; // restart the animation
    tap.classList.add('go');
    await sleep(450);
    arrow.classList.remove('show');
  }

  // A card in the middle of the screen (welcome and goodbye). Waits for
  // its button (or Skip).
  async function centerCard(title, body, buttonLabel) {
    zoomOut();
    spot.classList.add('full');
    card.classList.remove('side');
    card.classList.add('centered', 'show');
    card.style.top = '';
    card.style.left = '';
    card.style.width = '';
    count.textContent = '';
    heading.hidden = false;
    heading.textContent = title;
    nextBtn.textContent = buttonLabel;
    nextBtn.classList.add('btn-primary');
    timer.parentElement.hidden = true;
    text.style.minHeight = '';
    text.textContent = '';
    await type(body);
    if (stopped) return;
    if (!matchMedia('(pointer: coarse)').matches) nextBtn.focus(); // keyboards only
    await new Promise((resolve) => {
      hurry = resolve; // Next (this card's button) and Skip both call it
    });
    hurry = null;
    heading.hidden = true;
    nextBtn.textContent = t('tourNext');
    nextBtn.classList.remove('btn-primary');
    timer.parentElement.hidden = false;
  }

  const example = EXAMPLE[getLang()] || EXAMPLE.en;
  const total = STEPS.length;
  try {
    await goTo('#/home');
    await centerCard(t('tourWelcomeTitle'), t('tourWelcome'), t('tourStart'));

    for (const [i, step] of STEPS.entries()) {
      if (stopped) break;
      await unzoom();
      step.before?.();
      if (step.go) await goTo(step.go);
      if (step.when && !step.when()) continue;

      const el = await waitFor(step.spot);
      if (!el) continue;
      timer.style.transition = 'none';
      timer.style.transform = 'scaleX(0)';
      count.textContent = t('tourCount', num(i + 1), num(total));
      card.classList.remove('show');
      text.textContent = '';
      const box = focus(el, step.extra);
      await sleep(reducedMotion() ? 50 : 500); // let the zoom finish
      // Measure the card with the whole text in it, and keep that height
      // while the text types itself, so it never grows over the box.
      const words = t(step.text, opensOn());
      text.style.minHeight = '';
      text.textContent = words;
      text.style.minHeight = text.offsetHeight + 'px';
      text.textContent = '';
      placeCard(box);
      card.classList.add('show');
      await type(words);
      if (stopped) break;

      // Type the example into the form.
      for (const [name, exampleKey] of Object.entries(step.fill || {})) {
        const input = document.querySelector(`.goal-form [name="${name}"]`);
        if (input) await typeInto(input, example[exampleKey]);
      }
      if (stopped) break;

      // Time to read: about the speed of reading aloud, plus a pause.
      await wait(1400 + words.length * 38, true);
      if (stopped) break;

      if (step.tap) {
        const target = find(step.tap);
        if (target) {
          await pointAndTap(target, step.longPoint);
          if (stopped) break;
          step.beforeTap?.();
          const link = target.closest('[href]');
          if (link) {
            await unzoom();
            location.replace(link.getAttribute('href'));
            await sleep(350);
          } else {
            target.click(); // a month or a goal kind: press it in place
            await sleep(1000); // a moment to see what the tap did
          }
        }
      }
    }

    if (!stopped) {
      setDemoDate(null);
      await goTo('#/home');
      card.classList.remove('show');
      await sleep(200);
      skipBtn.hidden = true;
      await centerCard(t('tourEndTitle'), t('tourEnd'), t('tourDone'));
    }
  } finally {
    setDemoDate(null);
    zoomOut();
    app.style.transformOrigin = '';
    document.removeEventListener('keydown', onKey);
    document.documentElement.classList.remove('touring');
    layer.classList.add('leaving');
    if (location.hash !== '#/home') await goTo('#/home');
    else redraw(); // put home back to today (it may have been drawn for August)
    await sleep(reducedMotion() ? 0 : 250);
    layer.remove();
    running = false;
  }
}
