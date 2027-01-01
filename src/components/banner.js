/*
  Profile banners: the strip at the top of someone's page, behind their
  photo. Unlocked at BANNER_GOALS goals (hidden ones count too).

  people/{uid}.banner is 'p1'..'p6' (one of the designs below) or 'custom'
  (their own photo, kept in people/{uid}/banner/img so search and lists of
  people don't have to download it). Pictures are drawn here as SVG, so
  the designs cost nothing to store.
*/
import { t, num } from '../lib/i18n.js';

export const BANNER_GOALS = 5;
export const bannerUnlocked = (person) => (person?.goalCount || 0) >= BANNER_GOALS;

const TEAL = '#6AB0AF', SALMON = '#F5A89A', BUTTER = '#F2D06B', INK = '#1F4746', CREAM = '#FAF6ED';

// The same "random" each time, so a design never changes.
function dots(seed, n, colors, rMin, rMax) {
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let out = '';
  for (let i = 0; i < n; i++) {
    out += `<circle cx="${(rnd() * 600).toFixed(0)}" cy="${(rnd() * 300).toFixed(0)}" r="${(rMin + rnd() * (rMax - rMin)).toFixed(1)}" fill="${colors[i % colors.length]}"/>`;
  }
  return out;
}
const jar = (x, c) => `<g transform="translate(${x},86)"><rect x="14" y="0" width="32" height="12" rx="4" fill="${SALMON}"/>
  <path d="M18,12 v6 c0,6 -14,8 -14,16 v72 q0,8 8,8 h36 q8,0 8,-8 v-72 c0,-8 -14,-10 -14,-16 v-6" fill="#fff" stroke="#CFC8B8" stroke-width="2"/>
  <circle cx="20" cy="98" r="7" fill="${c[0]}"/><circle cx="36" cy="98" r="7" fill="${c[1]}"/><circle cx="28" cy="85" r="7" fill="${c[2]}"/></g>`;

export const PRESETS = {
  p1: { name: 'Marbles', svg: `<rect width="600" height="300" fill="${TEAL}"/>${dots(11, 60, [SALMON, BUTTER, '#fff', '#8CC4C3'], 5, 16)}` },
  p2: { name: 'Sunrise', svg: `<defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${SALMON}"/><stop offset="1" stop-color="${BUTTER}"/></linearGradient></defs>
    <rect width="600" height="300" fill="url(#g2)"/><circle cx="470" cy="210" r="90" fill="#fff" opacity=".35"/><circle cx="470" cy="210" r="55" fill="#fff" opacity=".45"/>` },
  p3: { name: 'Waves', svg: `<rect width="600" height="300" fill="${BUTTER}"/>
    <path d="M0,170 C100,120 200,220 300,170 S500,120 600,170 V300 H0Z" fill="${SALMON}"/>
    <path d="M0,215 C100,170 200,260 300,215 S500,170 600,215 V300 H0Z" fill="${TEAL}"/>` },
  p4: { name: 'Night', svg: `<rect width="600" height="300" fill="${INK}"/>${dots(5, 95, [BUTTER, '#fff', SALMON, TEAL], 1.2, 4.5)}<circle cx="520" cy="52" r="24" fill="${BUTTER}"/><circle cx="531" cy="45" r="21" fill="${INK}"/>` },
  p5: { name: 'Stripes', svg: `<rect width="600" height="300" fill="${CREAM}"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => `<path d="M${i * 70 - 300},300 L${i * 70},0 h35 L${i * 70 - 265},300Z" fill="${[TEAL, SALMON, BUTTER][i % 3]}"/>`).join('')}` },
  p6: { name: 'Jars', svg: `<rect width="600" height="300" fill="${CREAM}"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => jar(12 + i * 75, [[TEAL, SALMON, BUTTER], [SALMON, BUTTER, TEAL], [BUTTER, TEAL, SALMON]][i % 3])).join('')}` },
};

export const presetSvg = (id) => `<svg viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${PRESETS[id]?.svg || ''}</svg>`;

// What goes in the banner strip: a design, a photo (data URL), or nothing.
export function bannerInner(id, photo) {
  if (id === 'custom') return photo ? `<img src="${photo}" alt="">` : '';
  return PRESETS[id] ? presetSvg(id) : '';
}

// On your own page / settings before you've unlocked it.
export function lockedBanner(count) {
  const left = Math.max(0, BANNER_GOALS - (count || 0));
  return `<div class="banner-locked">
    <svg class="banner-lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>
    <span class="banner-locked-text">${t('bannerLocked', num(left), left)}</span>
    <span class="banner-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${BANNER_GOALS}" aria-valuenow="${Math.min(count || 0, BANNER_GOALS)}"><span style="width:${(Math.min(count || 0, BANNER_GOALS) / BANNER_GOALS) * 100}%"></span></span>
  </div>`;
}
