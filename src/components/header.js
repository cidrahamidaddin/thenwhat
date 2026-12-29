/*
  The header bar at the top of every screen (except sign-in).

  It's one bar with all the pieces in it; CSS decides which show:
    phone, home:          [logo  Then what?]    [search] [bell] [profile]
    phone, other screens: [back]        Page title         [  space  ]
    laptop, every screen: [logo  Then what?]  Goals Jar Letter  [search] [bell] [profile]
  The bell shows a number: follow requests waiting plus notifications not
  seen yet (bellBadge below; main.js updates it when data arrives).
  On a laptop the page title is shown in the page itself instead
  (pageHeading below), because the bar is busy with the links.

  appHeader({ page, title, back, backLabel })
    page       which link to highlight: 'home', 'jar', 'letter', 'search',
               'notifications', or 'menu' (the profile button)
    title      the page title (phone bar, and the laptop heading)
    minimal    no page links or profile button (pages shown while signed out)
    back       where the back button goes if there's nowhere to go back to
               (e.g. the page was opened from a link); none on home

  The back button (and the profile button while you're on the profile
  page) has the class "js-back": main.js makes it return to the page you
  came from. Pages that aren't in the laptop links (profile, goal editor)
  keep their back button on laptops too.

  Every piece is always there (unused ones are "hidden"), so the bar has
  the same shape on every screen: main.js can then keep the bar on the
  page and update it, instead of building a new one on each tap.
*/
import { getMe, unseenCount } from '../lib/store.js';
import { avatar } from './avatar.js';
import { t, num } from '../lib/i18n.js';

const icons = {
  back: `<svg class="dir" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`,
  search: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>`,
  person: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>`,
};

// A tiny jar as the logo: lid, glass, and three marbles in the month colors.
export const logo = `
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

// `action`: one extra icon button for this screen, in the top right corner
// (e.g. Share on Your public page).
export function appHeader({ page = '', title = '', back = '', backLabel = t('back'), minimal = false, action = '' } = {}) {
  const links = LINKS.map((l) => `
    <a href="${l.href}" ${l.page === page ? 'aria-current="page"' : ''}>${t(l.label)}</a>`).join('');
  const inLinks = LINKS.some((l) => l.page === page);
  const onProfile = page === 'menu';

  // On the profile page, the profile button is highlighted and takes you back.
  // It shows your profile picture once you have a username.
  const me = getMe();
  const face = me ? avatar(me, 'small') : icons.person;
  const profile = onProfile
    ? `<a class="icon-btn topbar-profile js-back" href="${back || '#/home'}" aria-current="page" aria-label="${t('back')}">${face}</a>`
    : `<a class="icon-btn topbar-profile" href="#/menu" aria-label="${t('account')}">${face}</a>`;

  const here = (p) => (p === page ? 'aria-current="page"' : '');
  const count = unseenCount();
  const tools = `
    <a class="icon-btn topbar-search" href="#/search" aria-label="${t('findPeople')}" title="${t('findPeople')}" ${here('search')}>${icons.search}</a>
    <a class="icon-btn topbar-bell" href="#/notifications" aria-label="${bellLabel(count)}" title="${t('notifications')}" ${here('notifications')}>${icons.bell}<span class="badge" aria-hidden="true" ${count ? '' : 'hidden'}>${badgeText(count)}</span></a>`;

  return `
  <header class="topbar ${back ? 'has-back' : ''} ${back && !inLinks ? 'wide-back' : ''} ${minimal ? 'minimal' : ''} ${action ? 'has-action' : ''}">
    <a class="icon-btn topbar-back js-back" href="${back || '#/home'}" aria-label="${backLabel}" ${back ? '' : 'hidden'}>${icons.back}</a>
    <a class="brand" href="#/home">${logo}<span>${t('appName')}</span></a>
    <p class="topbar-title" aria-hidden="true" ${title ? '' : 'hidden'}>${title}</p>
    <nav class="topbar-nav" aria-label="${t('navLabel')}">${links}</nav>
    ${tools}
    ${profile}
    ${action}
  </header>`;
}

const badgeText = (n) => (n > 9 ? `${num(9)}+` : num(n));
const bellLabel = (n) => (n ? t('notificationsNew', num(n)) : t('notifications'));

// Update the bell's number on the page as it is, without drawing the
// screen again (main.js calls this whenever data arrives).
export function updateBell(root) {
  const bell = root.querySelector('.topbar-bell');
  if (!bell) return;
  const n = unseenCount();
  const badge = bell.querySelector('.badge');
  badge.textContent = badgeText(n);
  badge.hidden = !n;
  bell.setAttribute('aria-label', bellLabel(n));
}

// The page's title as a heading. On a phone it's visually hidden (the bar
// shows it) but still read out by screen readers.
export const pageHeading = (title) => `<h1 class="page-heading">${title}</h1>`;
