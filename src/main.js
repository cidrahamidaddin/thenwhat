/*
  App entry point.

  Routing: the part of the URL after "#" says which screen to show,
  e.g. "#/home" or "#/jar". When it changes, the browser fires a
  "hashchange" event and we redraw. No library needed.
*/
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './styles/tokens.css';
import './styles/app.css';

import { getToday } from './lib/dates.js';
import { SAMPLE_GOALS } from './lib/goals.js';
import { renderHome } from './screens/home.js';

const app = document.getElementById('app');

// Temporary app state. In step 3 goals move to local storage,
// in step 4 to Firestore.
const params = new URLSearchParams(location.search);
const state = {
  goals: params.has('empty') ? [] : SAMPLE_GOALS, // ?empty shows the empty state
};
// Pretend every month BEFORE the current one has had its check-in saved,
// so the jar shows colored layers plus a gray current month.
function sampleCheckedIn(today) {
  if (today.getFullYear() !== 2027) return new Set(today.getFullYear() > 2027 ? [...Array(12).keys()] : []);
  return new Set([...Array(today.getMonth()).keys()]);
}

function comingSoon(title, step) {
  return `
  <div class="screen">
    <header class="app-bar"><h1>${title}</h1></header>
    <section class="card"><p class="meta">Coming in step ${step}.</p>
      <p><a class="text-link" href="#/home">Back to home</a></p></section>
  </div>`;
}

// Each route maps to a function that returns the screen's HTML.
const routes = {
  '/home': () => { const today = getToday(); return renderHome({ today, goals: state.goals, checkedIn: sampleCheckedIn(today) }); },
  '/jar': () => comingSoon('Your jar', 2),
  '/goal': () => comingSoon('Goal', 3),
  '/menu': () => comingSoon('Account', 4),
  '/share': () => comingSoon('Share my 2027 goals', 6),
};

function render() {
  const path = location.hash.slice(1) || '/home';
  // "/goal/g1" → "/goal": match on the first part of the path
  const base = '/' + (path.split('/')[1] || 'home');
  const screen = routes[base] || routes['/home'];
  app.innerHTML = screen();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);
render();
