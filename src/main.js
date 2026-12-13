/*
  App entry point.

  Routing: the part of the URL after "#" says which screen to show,
  e.g. "#/home" or "#/jar". When it changes, the browser fires a
  "hashchange" event and we redraw. No library needed.

  A route returns either an HTML string, or { html, mount } where mount()
  runs after the HTML is on the page, to attach tap handlers.
*/
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './styles/tokens.css';
import './styles/app.css';

import { YEAR, getToday } from './lib/dates.js';
import { getGoals } from './lib/store.js';
import { sampleCheckedIn, sampleNotes } from './lib/sample.js';
import { renderHome } from './screens/home.js';
import { renderJar, mountJar } from './screens/jar.js';
import { renderEditor, mountEditor } from './screens/editor.js';

const app = document.getElementById('app');

// ---- Testing helpers (from the URL) ----------------------------------------
//  ?date=2027-03-15  pretend it's that day
//  ?sample           fill an empty app with the sample goals
//  ?test             show the jar view's day slider
const params = new URLSearchParams(location.search);
const testMode = params.has('test');
let testDate = null; // set by the slider

const today = () => testDate || getToday();

// Day 0 = Dec 31, 2026 (empty jar); day 1 = Jan 1, 2027; ... day 365 = Dec 31.
const dateForDay = (n) => new Date(YEAR, 0, n);

// Everything a screen needs for a given day. Goals come from store.js
// (this device for now, Firestore from step 4).
function context(date) {
  return {
    today: date,
    goals: getGoals(),
    checkedIn: sampleCheckedIn(date),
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
  '/menu': () => comingSoon('Account', 4),
  '/share': () => comingSoon('Share my 2027 goals', 6),
};

function render() {
  const path = location.hash.slice(1) || '/home';
  // "/goal/g1" → "/goal": match on the first part of the path
  const [, first, ...rest] = path.split('/');
  const base = '/' + (first || 'home');
  const screen = (routes[base] || routes['/home'])(rest.map(decodeURIComponent));
  const { html, mount } = typeof screen === 'string' ? { html: screen } : screen;
  app.innerHTML = html;
  mount?.(app);
}

// Only jump to the top when moving to a different screen, not on a redraw.
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
render();
