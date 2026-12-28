/*
  "How it works": a guided trailer that plays by itself the first time
  someone opens the app (and again from the account page).

  It walks through the real app, not pictures of it. After a welcome card,
  each step:
    1. goes to a screen (by changing the address, like a tap would)
    2. frames one box on it: everything else gets darker (the "spotlight"),
       and the frame glides from box to box
    3. types a short explanation, letter by letter (and sometimes types
       into the form too, like "Read 12 books")
    4. waits for you to press "Next" (no timer: reading against a clock
       is stressful)
    5. if the step does something, an arrow points at the button, a tap
       circle appears on it, and the button is pressed for you

  On arriving at a new screen, the page shows for a moment with no dark
  layer, so you see where you are before it zooms in.

  Between steps everything happens one thing at a time, so nothing ever
  talks about a box that isn't there yet: the card fades out, the page
  zooms back out, the spotlight moves to the next box, and only then does
  the card come back with the new text. A button that changes what's
  shown (like a goal kind) is pressed *before* its explanation, so the
  text always describes what's on the screen.

  Nothing is saved: the goal it fills in is never added, the jar is first
  shown as it is today, then as a pretend August (see setDemoDate), and
  the "Run a 10K" goal it opens
  is a pretend goal that only lives in memory (see setDemoGoal in
  store.js). "Skip" or Esc ends it.

  (The page can also zoom in on a box, with transform: scale(z) around the
  box's center, but MAX_ZOOM is 1: zooming in and out between steps looked
  jumpy.) The spotlight is an
  empty box with a huge shadow around it (box-shadow: 0 0 0 200vmax): the
  shadow is the dark layer, and the box itself is the hole you see through.
*/
import { t, num, getLang, monthName } from '../lib/i18n.js';
import { opensOn } from '../screens/letter.js';
import { YEAR, DAYS_IN_YEAR, dayOfYear, getToday } from '../lib/dates.js';
import { jarSvg } from './jar.js';
import { sampleCheckedIn } from '../lib/sample.js';
import { setDemoGoal, DEMO_GOAL_ID, getUid } from '../lib/store.js';
import { pushState, pushChoices } from '../lib/push.js';
import { celebrate } from './dialog.js';

const SEEN = 'thenwhat.tourSeen';
// The page used to zoom in a little on each box, but zooming in and out
// between steps looked jumpy: 1 means no zoom, the frame just glides.
const MAX_ZOOM = 1;
const MARGIN = 10; // a box taller than the screen is cut off this far inside it
const PAD = 8; // space between a box and its frame
const EDGE = 4; // a frame never comes closer than this to the screen's edge
const FADE = 260; // how long the card takes to fade in or out (see .tour-card)
const ARRIVE = 1000; // how long a new screen shows before the frame comes
const MOVE = 560; // how long the spotlight takes to move (see .tour-spot), plus a moment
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
const field = (name) => `.goal-form .field:has([name="${name}"])`;

// The month whose check-in the jar part shows (it has a note in the
// pretend August's sample data).
const month = 6; // July

// Example text typed into the goal form, in the app's language.
const EXAMPLE = {
  en: { title: 'Read 12 books' },
  ar: { title: 'قراءة ١٢ كتابًا' },
};

// The pretend goal the trailer opens, views, edits and finishes.
const DEMO = {
  en: {
    title: 'Run a 10K',
    steps: ['Run 2K without stopping', 'Run a 5K', 'Run a 10K'],
    why: 'To feel strong, and to finish something I once thought I couldn’t.',
  },
  ar: {
    title: 'الجري ١٠ كم',
    steps: ['الجري ٢ كم دون توقف', 'الجري ٥ كم', 'الجري ١٠ كم'],
    why: 'لأشعر بالقوة، ولأنجز شيئًا كنت أظن أنني لا أستطيعه.',
  },
};
function demoGoal() {
  const d = DEMO[getLang()] || DEMO.en;
  return {
    title: d.title,
    kind: 'steps',
    // The first two steps are done; the trailer ticks off the last one.
    steps: d.steps.map((text, i) => ({ text, done: i < 2 })),
    category: 'Health and fitness',
    why: d.why,
    createdAt: new Date().toISOString(),
  };
}

/*
  The steps. Each one can have:
    go         a screen to open first (quietly, no arrow)
    before     something to do before the step starts
    when       skip the step if this returns false
    pretend    switch to the pretend August first (behind the dark layer)
    press      a button to press first, before the explanation (e.g. a
               goal kind, so the text matches what's on the screen)
    spot       the box to zoom into (extra: a second box to include)
    text       what to say (an i18n key, or a function giving [key, ...values])
    fill       form fields to type the example into, after the explanation
    tap        a button that leads somewhere else, pressed at the end
    beforeTap  something to do just before pressing it
    finish     the celebration you get when a goal is finished
    yourTap    a button YOU press (the tour waits): taps on it go through the
               dark layer. Next becomes "Not now". The step ends when
               doneWhen shows up on the screen, or on "Not now".
*/
let pushDeclined = false; // "Not now" on turning notifications on (startTour)
const STEPS = [
  // Home
  { go: '#/home', spot: '.top-card .top-info', text: 'tourHome' },
  { spot: '.top-card .jar-link', text: 'tourJar', tap: '.top-card .open-jar' },

  // The jar as it really is today (empty before 2027)...
  { spot: '.jar-screen .jar-big', text: () => ['tourJarNow', dayOfYear(getToday())] },
  // ...then a month's check-in. Months only have notes once they're over,
  // so behind the dark layer it quietly becomes a pretend August 20.
  { pretend: true, press: () => `.chip[data-month="${month}"]`, spot: '.jar-screen .chips', extra: '.jar-screen .note-card',
    text: () => ['tourMonths', monthName(month)] },
  { spot: '.jar-screen .jar-big', text: () => ['tourLayer', monthName(month)],
    // The month's marbles light up (gray to color) once the box is on the jar.
    before: () => {
      const jar = document.querySelector('.jar-screen .jar-big');
      jar?.querySelectorAll(`circle.m${month}`).forEach((c) => c.classList.add('lit'));
      jar?.classList.remove('lighting'); void jar?.offsetWidth; jar?.classList.add('lighting');
    },
    // Back home with the back button, like a person would. (On laptops
    // there's no back button there; the next step's `go` takes over.)
    tap: '.topbar .topbar-back', beforeTap: () => setDemoDate(null) },

  // Adding a goal
  { go: '#/home', before: () => setDemoDate(null), spot: '.home .section-head', text: 'tourAdd',
    tap: '.home .section-head .icon-btn' },
  { spot: field('title'), text: 'tourTitleField', fill: { title: 'title' } },
  // The three kinds: one sentence, no taps.
  { spot: '.goal-form .segmented', text: 'tourKinds' },
  { spot: '.goal-form .delete-note', text: 'tourDelete' },
  { spot: '.editor-import', text: 'tourImport' },

  // Looking at a goal, editing it, finishing it (the pretend "Run a 10K")
  // The pretend goal appears on the home list, and the trailer taps it.
  { go: '#/home', before: () => setDemoGoal(demoGoal()), spot: `.home .goal-card[href="#/goal/${DEMO_GOAL_ID}"]`,
    text: 'tourView', tap: `.home .goal-card[href="#/goal/${DEMO_GOAL_ID}"]` },
  { spot: '.goal-view-card', text: 'tourViewPage', tap: '.goal-view .edit-btn' },
  // Say it first, then tick the step (ticking first, then saying "tick it
  // off", sounded like it hadn't happened yet).
  { spot: '.goal-form .steps-list', text: 'tourTick', tap: '.goal-form .steps-list .step-row:nth-child(3) .step-done' },
  { finish: true },

  // Notifications: the bell, then turning phone notifications on
  { go: '#/home', before: () => setDemoGoal(null), spot: '.topbar-bell', text: 'tourBell', tap: '.topbar-bell' },
  // Notifications off: you turn them on yourself (a phone only asks for
  // permission after a real tap). Then the quiet "on" line, if you did.
  { spot: '.notes-screen .push-card', when: () => !!document.querySelector('.notes-screen .push-toggle'),
    text: 'tourPushTap', yourTap: '.notes-screen .push-toggle', doneWhen: '.notes-screen .push-line' },
  // Only once they're on. Not installed, blocked or not supported: no
  // notification step at all (nothing to turn on from here).
  { spot: '.notes-screen .push-line', when: () => !pushDeclined && !!document.querySelector('.notes-screen .push-line'),
    text: 'tourPushOn' },

  // Account page, sharing, the letter
  { go: '#/home', spot: '.topbar-profile', text: 'tourAccount', tap: '.topbar-profile' },
  { press: letterLink, spot: ['.letter-screen .paper', '.letter-screen .envelope'], text: 'tourLetter' },
  { when: () => find('.letter-screen .btn-seal'), spot: '.letter-screen .btn-seal', text: 'tourSeal' },
  { when: () => find('.letter-screen .envelope'), spot: '.letter-screen .envelope', text: 'tourSealed' },
];

let running = false;
export const tourRunning = () => running;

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
    </div>`;
  document.body.append(layer);
  // Keep the layer over the part of the page that's on screen (it sits on
  // the page, not fixed to the screen: see .tour in app.css).
  const pin = () => {
    layer.style.top = `${Math.max(0, window.scrollY)}px`;
    layer.style.height = `${innerHeight}px`;
  };
  document.activeElement?.blur?.(); // close the keyboard if it's open
  // Where the layer really is on screen. Positions are measured on screen
  // and set inside the layer, so taking this off makes them match even when
  // an iPhone reports the scroll a little wrong (just after the keyboard).
  const at = () => layer.getBoundingClientRect();
  pin();
  window.addEventListener('scroll', pin, { passive: true });
  window.addEventListener('resize', pin);
  // The zoom makes the page a little wider than the screen. Don't let it
  // scroll sideways (in Arabic it otherwise slides the whole page over).
  document.documentElement.classList.add('touring');
  // The tour shows the normal jar, not the countdown hourglass (home.js).
  document.querySelectorAll('.jar-small[data-sand]').forEach((el) => {
    el.removeAttribute('data-sand');
    el.innerHTML = jarSvg({ day: 0, checkedIn: new Set() });
  });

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

  // A tap on the dark layer over the button you're asked to press goes
  // through to it (yourTap steps). A real tap, so the phone can ask.
  let yourTarget = null;
  layer.addEventListener('click', (e) => {
    if (!yourTarget || card.contains(e.target)) return;
    const b = document.querySelector(yourTarget);
    const r = b?.getBoundingClientRect();
    if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) b.click();
  });

  // Ending early: every wait below checks `stopped`.
  let stopped = false;
  pushDeclined = false;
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

  // A wait that Next (or Skip) cuts short.
  const wait = (ms) => new Promise((resolve) => {
    const id = setTimeout(done, ms);
    function done() { clearTimeout(id); hurry = null; resolve(); }
    hurry = done;
  });
  // Wait for Next (or Skip), however long it takes.
  const waitForNext = () => new Promise((resolve) => {
    hurry = () => { hurry = null; resolve(); };
  });
  // Set after changing screens: the next step shows the page for a moment.
  let arrived = false;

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
    if (inTopBar(el)) { if (scrollY !== 0) window.scrollTo(0, 0); return; }
    const bar = document.querySelector('.topbar');
    const barH = bar ? bar.getBoundingClientRect().height : 0;
    const r = areaOf(el, extra);
    const room = innerHeight - barH;
    // Small boxes: centered at 35% of the space under the bar.
    // Tall ones: their top just under the bar.
    const wanted = r.height < room * 0.4 ? barH + room * 0.35 - r.height / 2 : barH + 20;
    // Never ask to scroll past the top or the bottom: iPhone Safari lets the
    // page bounce there for a moment, so the boxes were measured too low.
    const max = document.documentElement.scrollHeight - innerHeight;
    const y = Math.round(Math.min(Math.max(0, scrollY + r.top - wanted), Math.max(0, max)));
    if (Math.abs(y - scrollY) >= 1) window.scrollTo(0, y);
  }

  // Zoom into the box and move the spotlight onto it.
  // zoom: false keeps the page at its size (for buttons the tour taps:
  // zooming in on them, then out again, made the page jump).
  function focus(el, extra, zoom = true) {
    // Measure the page at its normal size: switch the zoom animation off
    // for a moment, so the page is really back to normal right now.
    app.style.transition = 'none';
    zoomOut();
    void app.offsetWidth; // apply it now
    scrollToShow(el, extra);
    pin();
    const r = areaOf(el, extra);
    const a = app.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    // Zoom less for wide boxes, so the box still fits on the screen.
    let z = Math.min(MAX_ZOOM, (innerWidth - 2 * MARGIN - 2 * PAD) / r.width);
    if (z < 1 || reducedMotion() || inTopBar(el) || !zoom) z = 1;
    // On big screens #app is zoomed with CSS zoom (--z, see app.css): the
    // measurements are in screen pixels, the origin is in #app's own.
    const zf = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1;
    app.style.transformOrigin = `${(cx - a.left) / zf}px ${(cy - a.top) / zf}px`;
    app.style.transition = '';
    void app.offsetWidth;
    app.style.transform = z === 1 ? '' : `scale(${z})`;

    // The center stays put and the size grows by z.
    const w = r.width * z, h = r.height * z;
    // How much room there is between the box and each edge of the screen.
    const roomX = Math.min(cx - w / 2, innerWidth - (cx + w / 2)) - EDGE;
    const roomY = Math.min(cy - h / 2, innerHeight - (cy + h / 2)) - EDGE;
    const fitsY = roomY >= 0;
    // The same space on every side: 8px, or less for a box close to an
    // edge (like the account button), so the frame stays even instead of
    // being squashed on one side.
    let pad = Math.max(0, Math.min(PAD, roomX, fitsY ? roomY : PAD));
    let left = cx - w / 2 - pad, right = cx + w / 2 + pad;
    let top = cy - h / 2 - pad, bottom = cy + h / 2 + pad;
    if (!fitsY) { // taller than the screen: cut it off at the edges
      top = Math.max(MARGIN, top);
      bottom = Math.min(innerHeight - MARGIN, bottom);
    }
    const box = { left, top, width: right - left, height: bottom - top };

    // Corners that follow the box: a round frame for a round button, and
    // for the rest the box's own corner plus the padding.
    const radius = extra ? 18 : parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const round = !extra && radius >= Math.min(r.width, r.height) / 2 - 1;
    const corner = round ? Math.min(box.width, box.height) / 2 : Math.max(10, radius * z + pad);
    const o = at();
    Object.assign(spot.style, {
      left: left - o.left + 'px', top: top - o.top + 'px', width: box.width + 'px', height: box.height + 'px',
      borderRadius: corner + 'px',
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
      card.style.left = (roomRight >= roomLeft ? right + 32 : box.left - 32 - w) - at().left + 'px';
      top = Math.min(Math.max(12, box.top + box.height / 2 - card.offsetHeight / 2), innerHeight - card.offsetHeight - 12);
    } else {
      // No room anywhere (a tall box on a short screen): the card sits at
      // the bottom, over the end of the box. The frame keeps the whole box
      // (cutting it short looked like part of the box was missing).
      top = innerHeight - cardH - 16;
    }
    card.style.top = top - at().top + 'px';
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

  // Fade the card out (if it's showing) and wait until it's gone.
  async function hideCard() {
    if (!card.classList.contains('show')) return;
    card.classList.remove('show');
    await sleep(reducedMotion() ? 0 : FADE);
  }
  // Darken the whole screen (while changing screens).
  const dimAll = () => spot.classList.add('full');

  // Pressing a button: the card fades away, the spotlight moves onto the
  // button, the arrow points at it, then a tap circle shows on it.
  async function pointAndTap(el, long) {
    await Promise.all([hideCard(), unzoom()]);
    focus(el, null, false);
    await sleep(reducedMotion() ? 50 : MOVE);
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    // Under the button pointing up, or above it pointing down if the
    // button is near the bottom of the screen.
    const below = r.bottom + 70 < innerHeight;
    arrow.classList.toggle('down', !below);
    const o = at();
    arrow.style.left = x - 20 - o.left + 'px';
    arrow.style.top = (below ? r.bottom + 8 : r.top - 64) - o.top + 'px';
    arrow.classList.add('show');
    await wait(long ? 1800 : 1100);
    if (stopped) return;
    tap.style.left = x - 24 - o.left + 'px';
    tap.style.top = r.top + r.height / 2 - 24 - o.top + 'px';
    tap.classList.remove('go');
    void tap.offsetWidth; // restart the animation
    tap.classList.add('go');
    await sleep(450);
    arrow.classList.remove('show');
  }

  // A card in the middle of the screen (welcome, goodbye, a finished goal).
  // Waits for its button (or Skip).
  async function centerCard(title, body, buttonLabel) {
    await Promise.all([hideCard(), unzoom()]);
    dimAll();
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
    text.style.minHeight = '';
    text.textContent = '';
    await type(body);
    if (stopped) return;
    if (!matchMedia('(pointer: coarse)').matches) nextBtn.focus(); // keyboards only
    await waitForNext(); // Next (this card's button) and Skip both end it
    await hideCard();
    card.classList.remove('centered');
    heading.hidden = true;
    nextBtn.textContent = t('tourNext');
    nextBtn.classList.remove('btn-primary');
  }

  const example = EXAMPLE[getLang()] || EXAMPLE.en;
  // The counter ("3 of 19") counts only the steps you'll see. Known ahead:
  // the notification step (only with something to turn on, or already on),
  // the letter (sealed or not: one of its two last steps), and the
  // celebration isn't a numbered step.
  const pushOn = () => { const c = pushChoices(getUid()); return c.social || c.reminders; };
  const willShow = (step) => {
    if (step.finish) return false;
    if (step.yourTap) return pushState() === 'ready' && !pushOn();
    if (step.spot === '.notes-screen .push-line') return pushState() === 'ready' && pushOn();
    if (step.spot === '.letter-screen .envelope' && step.when) return false; // counted with the seal step
    return true;
  };
  let total = STEPS.filter(willShow).length;
  let shown = 0;
  try {
    await goTo('#/home');
    await centerCard(t('tourWelcomeTitle'), t('tourWelcome'), t('tourStart'));

    for (const [i, step] of STEPS.entries()) {
      if (stopped) break;
      // 1. The old card fades out while the page zooms back out.
      await Promise.all([hideCard(), unzoom()]);
      arrow.classList.remove('show');
      step.before?.();
      if (step.go && location.hash !== step.go) {
        dimAll(); // no frame left on a box of the old screen
        await goTo(step.go);
        arrived = true;
      }
      if (step.when && !step.when()) continue;
      // The pretend August: its months have notes. The jar itself keeps
      // looking like today's until the month is pressed (see below), so it
      // changes when you'd expect it to.
      let pretendJar = null;
      if (step.pretend) {
        setDemoDate(new Date(YEAR, 7, 20));
        redraw(); // draws the screen straight away, so the swap below is never seen
        const jarEl = document.querySelector('.jar-screen .jar-big');
        const countEl = document.querySelector('.jar-screen .jar-count');
        if (jarEl) {
          pretendJar = { jarEl, countEl, svg: jarEl.innerHTML, count: countEl?.textContent };
          const day = Math.min(dayOfYear(getToday()), DAYS_IN_YEAR);
          jarEl.innerHTML = jarSvg({ day, checkedIn: sampleCheckedIn(getToday()) });
          if (countEl) countEl.textContent = t('jarCount', num(day), num(DAYS_IN_YEAR));
        }
      }

      if (step.finish) {
        // Finishing a goal: the real celebration, then a word about it.
        dimAll();
        celebrate();
        await wait(3400);
        document.querySelector('dialog.celebrate')?.close();
        if (stopped) break;
        await sleep(300);
        await centerCard(t('tourFinishTitle'), t('tourFinish'), t('tourNext'));
        continue;
      }

      // 2. Press first (e.g. a goal kind), so the text that comes next
      //    describes what's already on the screen.
      if (step.press) {
        const button = await waitFor(typeof step.press === 'function' ? step.press() : step.press);
        if (button) {
          await pointAndTap(button);
          if (stopped) break;
          const link = button.closest('[href]');
          if (link) {
            await unzoom();
            dimAll();
            location.replace(link.getAttribute('href'));
            await sleep(350);
            arrived = true;
          } else {
            button.click();
            if (pretendJar) { // now the jar shows the pretend year, the month lit up
              pretendJar.jarEl.innerHTML = pretendJar.svg;
              if (pretendJar.countEl) pretendJar.countEl.textContent = pretendJar.count;
            }
            await sleep(reducedMotion() ? 200 : 800); // a moment to see what changed
          }
        }
      }

      const el = await waitFor(step.spot);
      if (!el) continue;
      // Just arrived on this screen: show it plainly for a moment first.
      if (arrived) {
        arrived = false;
        window.scrollTo(0, 0);
        spot.classList.add('clear');
        await sleep(reducedMotion() ? 0 : ARRIVE);
        if (stopped) break;
        spot.classList.remove('clear');
      }
      shown++;
      count.textContent = t('tourCount', num(shown), num(total));
      text.textContent = '';
      // 3. The spotlight moves to the new box. Wait until it's there.
      const box = focus(el, step.extra);
      await sleep(reducedMotion() ? 50 : MOVE);
      // 4. Only then the card comes back, with the new text.
      // Measure the card with the whole text in it, and keep that height
      // while the text types itself, so it never grows over the box.
      const [key, ...values] = typeof step.text === 'function' ? step.text() : [step.text, opensOn()];
      const words = t(key, ...values);
      text.style.minHeight = '';
      text.textContent = words;
      text.style.minHeight = text.offsetHeight + 'px';
      text.textContent = '';
      placeCard(box);
      card.classList.add('show');
      await sleep(reducedMotion() ? 0 : FADE / 2);
      await type(words);
      if (stopped) break;

      // Type the example into the form.
      for (const [name, exampleKey] of Object.entries(step.fill || {})) {
        const input = document.querySelector(`.goal-form [name="${name}"]`);
        if (input) await typeInto(input, example[exampleKey]);
      }
      if (stopped) break;

      // Your turn: wait for the screen to change (doneWhen), or "Not now".
      if (step.yourTap) {
        yourTarget = step.yourTap;
        nextBtn.textContent = t('tourNotNow');
        nextBtn.classList.add('quiet'); // the button on the page is the main one
        const poll = setInterval(() => { if (document.querySelector(step.doneWhen)) hurry?.(); }, 300);
        await waitForNext();
        clearInterval(poll);
        yourTarget = null;
        nextBtn.textContent = t('tourNext');
        nextBtn.classList.remove('quiet');
        pushDeclined = !document.querySelector(step.doneWhen);
        if (!pushDeclined) total++; // the "they're on" step comes next
        if (stopped) break;
        continue;
      }

      // Wait for Next: read at your own pace.
      await waitForNext();
      if (stopped) break;

      // 5. A button that leads to another screen.
      if (step.tap) {
        const target = find(step.tap);
        if (target) {
          await pointAndTap(target, step.longPoint);
          if (stopped) break;
          step.beforeTap?.();
          const link = target.closest('[href]');
          await unzoom();
          dimAll();
          if (link) location.replace(link.getAttribute('href'));
          else target.click();
          await sleep(350);
          arrived = true;
        }
      }
    }

    if (!stopped) {
      setDemoDate(null);
      await goTo('#/home');
      skipBtn.hidden = true;
      await centerCard(t('tourEndTitle'), t('tourEnd'), t('tourDone'));
    }
  } finally {
    setDemoDate(null);
    setDemoGoal(null);
    document.querySelector('dialog.celebrate')?.close();
    zoomOut();
    app.style.transformOrigin = '';
    document.removeEventListener('keydown', onKey);
    document.documentElement.classList.remove('touring');
    layer.classList.add('leaving');
    if (location.hash !== '#/home') await goTo('#/home');
    else redraw(); // put home back to today (it may have been drawn for August)
    await sleep(reducedMotion() ? 0 : 250);
    layer.remove();
    window.removeEventListener('scroll', pin);
    window.removeEventListener('resize', pin);
    running = false;
  }
}
