/*
  The "page not found" screen (#/notfound), for addresses that don't exist.
  Wrong hash addresses (#/oops) come here from main.js; wrong paths
  (/oops) come from public/404.html, which Firebase Hosting serves for
  any file it doesn't have.

  The animation (CSS, see .nf- in app.css), about 5 seconds, once:
    1. "4 0 4": the 0 is a ring of ten marbles, juggled around
    2. the jar's lid tips open, and the marbles drop into the jar one by one
    3. the lid closes, and a dashed 0 is left where the marbles were
  The button takes you home. With Reduce Motion it's a still picture.
*/
import { appHeader } from '../components/header.js';
import { t, num } from '../lib/i18n.js';

// The 0 is a ring of ten marbles around (120, 62). The whole ring spins
// (juggling), then each marble drops into its own spot in the jar, by
// way of the jar's mouth. --mx/--my and --dx/--dy are how far it travels
// to get there (see the .nf-marble keyframes in app.css).
const CENTER = [120, 62];
const RADIUS = 30;
const COLORS = ['#6AB0AF', '#F5A89A', '#F2D06B'];
const MOUTH = [120, 140];
// Spots in the jar, bottom row first: 5, then 4, then 1 on top.
const SPOTS = [
  [98, 209], [109, 209], [120, 209], [131, 209], [142, 209],
  [103.5, 199], [114.5, 199], [125.5, 199], [136.5, 199],
  [120, 189],
];

const marble = (i) => {
  const angle = (-90 + i * 36) * Math.PI / 180; // from the top, clockwise
  const cx = CENTER[0] + RADIUS * Math.cos(angle);
  const cy = CENTER[1] + RADIUS * Math.sin(angle);
  const [ex, ey] = SPOTS[i];
  const f = (n) => n.toFixed(1);
  return `<circle class="nf-marble" style="--i:${i};--mx:${f(MOUTH[0] - cx)}px;--my:${f(MOUTH[1] - cy)}px;--dx:${f(ex - cx)}px;--dy:${f(ey - cy)}px"
    cx="${f(cx)}" cy="${f(cy)}" r="5.5" fill="${COLORS[i % 3]}"/>`;
};

export function notFoundArt() {
  return `
  <svg class="nf-art" viewBox="0 0 240 230" aria-hidden="true">
    <text class="nf-four" x="46" y="96" text-anchor="middle">${num(4)}</text>
    <text class="nf-four" x="194" y="96" text-anchor="middle">${num(4)}</text>
    <circle class="nf-ring" cx="120" cy="62" r="30"/>
    <path class="nf-glass" d="M100,160 L100,166 C100,170 88,171 88,178 L88,214 Q88,220 94,220 L146,220 Q152,220 152,214 L152,178 C152,171 140,170 140,166 L140,160"/>
    <g class="nf-orbit">${SPOTS.map((_, i) => marble(i)).join('')}</g>
    <rect class="nf-lid" x="96" y="150" width="48" height="10" rx="3"/>
  </svg>`;
}

export function renderNotFound({ signedIn = true } = {}) {
  return `
  ${appHeader({ title: '', back: '#/home', minimal: !signedIn })}
  <div class="screen not-found">
    ${notFoundArt()}
    <h1 class="nf-title">${t('notFoundTitle')}</h1>
    <p class="nf-text">${t('notFoundText')}</p>
    <a class="btn-primary nf-btn" href="#/home">${t(signedIn ? 'notFoundHome' : 'notFoundStart')}</a>
  </div>`;
}
