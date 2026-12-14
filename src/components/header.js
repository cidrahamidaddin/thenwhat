/*
  The header bar at the top of every screen (except sign-in).

  It's one bar with all the pieces in it; CSS decides which show:
    phone, home:          [logo  Then what?]               [profile]
    phone, other screens: [back]        Page title         [  space  ]
    laptop, every screen: [logo  Then what?]  Goals Jar Letter  [profile]
  On a laptop the page title is shown in the page itself instead
  (pageHeading below), because the bar is busy with the links.

  appHeader({ page, title, back, backLabel })
    page       which link to highlight: 'home', 'jar', 'letter' or none
    title      the page title (phone bar, and the laptop heading)
    back       where the back button goes, e.g. '#/home'; none on home
*/
import { t } from '../lib/i18n.js';

const icons = {
  back: `<svg class="dir" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`,
  person: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>`,
};

// A tiny jar as the logo: lid, glass, and three marbles in the month colors.
const logo = `
<svg class="logo" viewBox="0 0 28 36" aria-hidden="true">
  <rect class="logo-lid" x="7" y="1" width="14" height="5" rx="1.5"/>
  <path class="logo-glass" d="M9,6 L9,9 C9,11 3,11.5 3,15 L3,31 Q3,34 6,34 L22,34 Q25,34 25,31 L25,15 C25,11.5 19,11 19,9 L19,6"/>
  <circle cx="9.5" cy="28.6" r="3" fill="#6AB0AF"/>
  <circle cx="16" cy="28.6" r="3" fill="#F5A89A"/>
  <circle cx="12.8" cy="23.2" r="3" fill="#F2D06B"/>
</svg>`;

const LINKS = [
  { page: 'home', href: '#/home', label: 'navGoals' },
  { page: 'jar', href: '#/jar', label: 'navJar' },
  { page: 'letter', href: '#/letter', label: 'navLetter' },
];

export function appHeader({ page = '', title = '', back = '', backLabel = '' } = {}) {
  const links = LINKS.map((l) => `
    <a href="${l.href}" ${l.page === page ? 'aria-current="page"' : ''}>${t(l.label)}</a>`).join('');

  return `
  <header class="topbar ${back ? 'has-back' : ''}">
    ${back ? `<a class="icon-btn topbar-back" href="${back}" aria-label="${backLabel}">${icons.back}</a>` : ''}
    <a class="brand" href="#/home">${logo}<span>${t('appName')}</span></a>
    ${title ? `<p class="topbar-title" aria-hidden="true">${title}</p>` : ''}
    <nav class="topbar-nav" aria-label="${t('navLabel')}">${links}</nav>
    <a class="icon-btn topbar-profile" href="#/menu" aria-label="${t('account')}">${icons.person}</a>
  </header>`;
}

// The page's title as a heading. On a phone it's visually hidden (the bar
// shows it) but still read out by screen readers.
export const pageHeading = (title) => `<h1 class="page-heading">${title}</h1>`;
