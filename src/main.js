/*
  App entry point.

  Routing: the part of the URL after "#" says which screen to show,
  e.g. "#/home" or "#/jar". When it changes, the browser fires a
  "hashchange" event and we redraw. No library needed.

  A route returns either an HTML string, or { html, mount } where mount()
  runs after the HTML is on the page, to attach tap handlers.

  Sign-in: the app is in one of three states.
    loading    Firebase is still checking whether you're signed in
    signedOut  show the sign-in screen
    signedIn   show the app, with your goals synced from Firestore
*/
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/lora';
import './styles/tokens.css';
import './styles/app.css';

import { YEAR, getToday } from './lib/dates.js';
import { getThemeChoice, setThemeChoice } from './lib/theme.js';
import { onUser, redirectError } from './lib/auth.js';
import { startSync, stopSync, getGoals, hasData, getSavedTheme, getLoadError } from './lib/store.js';
import { signOut } from './lib/auth.js';
import { sampleCheckedIn, sampleNotes } from './lib/sample.js';
import { renderHome } from './screens/home.js';
import { renderJar, mountJar } from './screens/jar.js';
import { renderEditor, mountEditor } from './screens/editor.js';
import { renderMenu, mountMenu } from './screens/menu.js';
import { letterRoute } from './screens/letter.js';
import { renderSignIn, mountSignIn, showSignInError } from './screens/signin.js';

const app = document.getElementById('app');

// ---- Testing helpers (from the URL) ----------------------------------------
//  ?date=2027-03-15  pretend it's that day
//  ?test             show the jar view's day slider
//  ?emulator         use the local Firebase emulators (this computer only)
//  ?emulator&sample  ...and give a new test account the sample goals
const params = new URLSearchParams(location.search);
const testMode = params.has('test');
let testDate = null; // set by the slider

const today = () => testDate || getToday();

// Day 0 = Dec 31, 2026 (empty jar); day 1 = Jan 1, 2027; ... day 365 = Dec 31.
const dateForDay = (n) => new Date(YEAR, 0, n);

// Everything a screen needs for a given day.
function context(date) {
  return {
    today: date,
    goals: getGoals(),
    checkedIn: sampleCheckedIn(date), // real check-ins arrive with the January milestone
    notes: sampleNotes(date),
    testMode,
  };
}

function comingSoon(title, step) {
  return `
  <div class="screen">
    <header class="app-bar"><h1>${title}</h1></header>
    <section class="card"><p class="meta">Coming in step ${step}.</p>
      <p><a class="text-link" href="#/home">Back to home</a></p></section>
  </div>`;
}

const loadingScreen = `<div class="screen loading" aria-busy="true" aria-label="Loading"></div>`;

// ---- Routes ------------------------------------------------------------------
const routes = {
  '/home': () => renderHome(context(today())),
  '/jar': () => {
    const ctx = context(today());
    return {
      html: renderJar(ctx),
      mount: (root) => mountJar(root, ctx, {
        ctxForDay: (n) => context(dateForDay(n)),
        onTestDay: (n) => { testDate = dateForDay(n); render(); },
      }),
    };
  },
  // "#/goal/new" adds a goal, "#/goal/<id>" edits one
  '/goal': (rest) => ({ html: renderEditor(rest[0] || 'new', today()), mount: mountEditor }),
  '/menu': () => ({ html: renderMenu(), mount: mountMenu }),
  '/letter': () => letterRoute(today()),
  '/share': () => comingSoon('Share my 2027 goals', 6),
};

// ---- Drawing the screen --------------------------------------------------------
let authState = 'loading';

function currentRoute() {
  const path = location.hash.slice(1) || '/home';
  // "/goal/g1" → base "/goal", rest ["g1"]
  const [, first, ...rest] = path.split('/');
  const base = routes['/' + first] ? '/' + first : '/home';
  return { base, rest: rest.map(decodeURIComponent) };
}

// Shown if Firestore won't send the goals (no connection on first use, or
// the security rules aren't published yet).
function loadErrorScreen(err) {
  return `
  <div class="screen">
    <header class="app-bar"><h1>Then what?</h1></header>
    <section class="card">
      <h3>Couldn't load your goals</h3>
      <p class="meta">${err?.code === 'permission-denied'
        ? "This is a problem on the app's side, not yours. Please try again later."
        : 'Check your internet connection and try again.'}${err?.code ? ` (${err.code})` : ''}</p>
      <button type="button" class="btn-primary retry">Try again</button>
      <button type="button" class="text-btn sign-out-error">Sign out</button>
    </section>
  </div>`;
}

function render() {
  if (authState === 'signedIn' && !hasData() && getLoadError()) {
    app.innerHTML = loadErrorScreen(getLoadError());
    app.querySelector('.retry').addEventListener('click', () => location.reload());
    app.querySelector('.sign-out-error').addEventListener('click', () => signOut());
    return;
  }
  if (authState === 'loading' || (authState === 'signedIn' && !hasData())) {
    app.innerHTML = loadingScreen;
    return;
  }
  if (authState === 'signedOut') {
    app.innerHTML = renderSignIn();
    mountSignIn(app);
    return;
  }
  const { base, rest } = currentRoute();
  const screen = routes[base](rest);
  const { html, mount } = typeof screen === 'string' ? { html: screen } : screen;
  app.innerHTML = html;
  mount?.(app);
}

// When goals change (here or on another device), redraw screens that show
// them. Not the goal editor or menu: that would wipe what you're typing.
let lastHadData = false;
function dataChanged() {
  // A theme chosen on another device follows you here.
  const saved = getSavedTheme();
  if (saved && saved !== getThemeChoice()) setThemeChoice(saved);

  const firstData = (!lastHadData && hasData()) || (!hasData() && getLoadError());
  lastHadData = hasData();
  if (firstData || ['/home', '/jar'].includes(currentRoute().base)) render();
}

// Firebase tells us whenever someone signs in or out (and once at start-up).
onUser((user) => {
  if (user) {
    authState = 'signedIn';
    startSync(user.uid, dataChanged);
  } else {
    authState = 'signedOut';
    stopSync();
    lastHadData = false;
  }
  render();
});

// If a redirect sign-in failed at Google, say so on the sign-in screen.
redirectError().then((err) => { if (err) showSignInError(app, err); });

// Only jump to the top when moving to a different screen, not on a redraw.
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
render();
