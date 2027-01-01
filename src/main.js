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
// Arabic fonts. They only download when Arabic text is on the screen.
import '@fontsource-variable/cairo';
import '@fontsource-variable/noto-naskh-arabic';
import './styles/tokens.css';
import './styles/app.css';

import { YEAR, getToday, getNow } from './lib/dates.js';
import { startSandClock, newYearDue, celebrate } from './components/newYear.js';
import { usingEmulator } from './lib/firebase.js';
import { getThemeChoice, setThemeChoice } from './lib/theme.js';
import { t, num, getLang, setLang } from './lib/i18n.js';
import { confirmDialog } from './components/dialog.js';
import { onUser, redirectError } from './lib/auth.js';
import { refreshPush } from './lib/push.js';
import { markCheerOpen } from './components/cheerRain.js';
import {
  startSync, stopSync, getGoals, getShownGoals, getMonthNotes, needsUsername, meIsKnown, hasData, getSavedLang, saveLang, getLoadError, isBrandNew, getMe,
} from './lib/store.js';
import { LANG_PICKED } from './screens/signin.js';
import { signOut } from './lib/auth.js';
import { sampleCheckedIn, sampleNotes } from './lib/sample.js';
import { monthsLit } from './lib/weeks.js';
import { renderHome, mountHome } from './screens/home.js';
import { renderJar, mountJar } from './screens/jar.js';
import { renderEditor, mountEditor } from './screens/editor.js';
import { renderGoalView, mountGoalView } from './screens/goalView.js';
import { renderProfile, mountProfile, OPEN_BANNER } from './screens/profile.js';
import { BANNER_GOALS } from './components/banner.js';
import { renderAdmin, mountAdmin, isAdmin } from './screens/admin.js';
import { renderSearch, mountSearch } from './screens/search.js';
import { renderPerson, mountPerson } from './screens/person.js';
import { renderNotifications, mountNotifications } from './screens/notifications.js';
import { renderFollowing, mountFollowing } from './screens/following.js';
import { updateBell } from './components/header.js';
import { renderMenu, mountMenu, renderSettings, mountSettings } from './screens/menu.js';
import { renderBlocked, mountBlocked } from './screens/blocked.js';
import { renderNotFound } from './screens/notFound.js';
import { letterRoute } from './screens/letter.js';
import { renderShare, mountShare } from './screens/share.js';
import { renderImport, mountImport } from './screens/import.js';
import { renderPrivacy } from './screens/privacy.js';
import { isDeleting, needsReauth, deleteAccount, DELETE_AFTER_REAUTH, GOODBYE } from './lib/account.js';
import { escapeHtml } from './lib/html.js';
import { uidOf } from './lib/people.js';
import { renderLinkPreview, mountLinkPreview, PREVIEW_DONE } from './screens/linkPreview.js';
import { shouldAutoStart, startTour, configureTour, tourRunning } from './components/tour.js';
import { renderSignIn, mountSignIn, showSignInError } from './screens/signin.js';
import { shouldShowInstall, renderInstall, mountInstall } from './screens/install.js';

const app = document.getElementById('app');

// The countdown sand drains live; at midnight on Jan 1 the year starts:
// the moment plays and the screen becomes Day 1. (In emulator tests only
// with ?newyear, which also shows it straight away.)
const showNewYear = () => { if (!usingEmulator || new URLSearchParams(location.search).has('newyear')) celebrate(); };
startSandClock(getNow, () => { render(); showNewYear(); });
if (newYearDue(getNow()) || (usingEmulator && new URLSearchParams(location.search).has('newyear'))) setTimeout(showNewYear, 600);

// The Letter link turns red while pressed (app.css). Keep it red until the
// letter page has been drawn, or it flashes back to grey in between.
document.addEventListener('pointerdown', (e) => {
  const a = e.target.closest('.topbar-nav a[href="#/letter"]');
  if (!a) return;
  a.classList.add('pressing');
  const off = () => a.classList.remove('pressing');
  a.addEventListener('pointerleave', off, { once: true });
  a.addEventListener('pointercancel', off, { once: true });
});
// The letter's fonts, fetched ahead of time so the letter page doesn't
// swap fonts the first time it opens.
(window.requestIdleCallback || setTimeout)(() => {
  for (const f of ['16px "Lora Variable"', 'italic 16px "Lora Variable"']) document.fonts?.load(f).catch(() => {});
});

// ---- Testing helpers (from the URL) ----------------------------------------
//  ?date=2027-03-15  pretend it's that day
//  ?test             show the jar view's day slider
//  ?emulator         use the local Firebase emulators (this computer only)
//  ?emulator&sample  ...and give a new test account the sample goals
const BANNER_NEWS = 'thenwhat.bannerNewsSeen';
const params = new URLSearchParams(location.search);
// Tapping a cheer's phone notification opens /?cheer=<goal>#/goal/<goal>:
// note it for the goal page (clapping rain), then tidy the address.
if (params.has('cheer')) {
  markCheerOpen(params.get('cheer'));
  params.delete('cheer');
  history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
}
// The "New: banners" notification opens /?banner#/profile: open the banner
// choices there (profile.js), and don't show the same news as a pop-up.
if (params.has('banner')) {
  sessionStorage.setItem(OPEN_BANNER, '1');
  localStorage.setItem(BANNER_NEWS, '1');
  params.delete('banner');
  history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
}
const testMode = params.has('test');
let testDate = null; // set by the slider

const today = () => testDate || getToday();

// Day 0 = Dec 31, 2026 (empty jar); day 1 = Jan 1, 2027; ... day 365 = Dec 31.
const dateForDay = (n) => new Date(YEAR, 0, n);

// Everything a screen needs for a given day.
function context(date) {
  return {
    today: date,
    goals: getShownGoals(),
    // The tour's pretend year uses sample months; otherwise they come from
    // your weekly answers and your month notes.
    checkedIn: tourRunning() ? sampleCheckedIn(date) : monthsLit(getGoals()),
    notes: tourRunning() ? sampleNotes(date) : getMonthNotes(),
    testMode,
  };
}

// The loading jar: lid opens, three marbles drop in, lid closes, repeat.
// Same markup and styles as the one in index.html (its <style> is in <head>).
const loadingScreen = () => `<div class="screen loading loader" aria-busy="true" aria-label="${t('loading')}"><svg viewBox="0 0 28 36" aria-hidden="true"><path class="l-glass" d="M9,6 L9,9 C9,11 3,11.5 3,15 L3,31 Q3,34 6,34 L22,34 Q25,34 25,31 L25,15 C25,11.5 19,11 19,9 L19,6"/><circle class="m1" cx="9.5" cy="28.6" r="3" fill="#6AB0AF"/><circle class="m2" cx="16" cy="28.6" r="3" fill="#F5A89A"/><circle class="m3" cx="12.8" cy="23.2" r="3" fill="#F2D06B"/><rect class="l-lid" x="7" y="1" width="14" height="5" rx="1.5"/></svg></div>`;

// ---- Routes ------------------------------------------------------------------
const routes = {
  '/home': () => ({ html: renderHome(context(today())), mount: (root) => mountHome(root, today()) }),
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
  // "#/goal/new" adds a goal, "#/goal/<id>" shows one, "#/goal/<id>/edit" edits it
  '/goal': (rest) => {
    const id = rest[0] || 'new';
    if (id !== 'new' && id !== 'steal' && rest[1] !== 'edit') {
      return { html: renderGoalView(id, today()), mount: (root) => mountGoalView(root, today()) };
    }
    return { html: renderEditor(id, today()), mount: (root) => mountEditor(root, { leaveTo }) };
  },
  '/menu': () => ({ html: renderMenu(), mount: mountMenu }),
  '/settings': () => ({ html: renderSettings(), mount: (root) => mountSettings(root, render) }),
  '/blocked': () => ({ html: renderBlocked(), mount: (root) => mountBlocked(root, render) }),
  '/profile': () => ({ html: renderProfile(), mount: (root) => mountProfile(root, { leaveTo }) }),
  // The owner's sign-ups page (admin.js); anyone else gets "page not found".
  '/admin': () => (isAdmin() ? { html: renderAdmin(), mount: mountAdmin } : renderNotFound()),
  '/search': () => ({ html: renderSearch(), mount: mountSearch }),
  // "#/u/<id>": someone's page
  '/u': (rest) => ({ html: renderPerson(rest[0] || ''), mount: mountPerson }),
  '/following': () => ({ html: renderFollowing(), mount: mountFollowing }),
  '/notifications': () => ({
    html: renderNotifications(),
    mount: (root) => mountNotifications(root, () => render({ onlyIfChanged: true })),
  }),
  '/letter': () => letterRoute(today()),
  '/share': () => ({ html: renderShare(), mount: mountShare }),
  '/import': () => ({ html: renderImport(), mount: mountImport }),
  '/privacy': () => renderPrivacy(),
  '/notfound': () => renderNotFound(),
  // "#/@lina": a shared link to someone's page. Looks up whose username it
  // is, then shows their page (#/u/<id>). See "Share my page" in profile.js.
  '/at': (rest) => ({
    html: `<div class="screen"><p class="meta">${t('loading')}</p></div>`,
    mount: async (root) => {
      const name = rest[0] || '';
      const uid = await uidOf(name).catch(() => null);
      if (location.hash.slice(2) !== '@' + encodeURIComponent(name) && location.hash.slice(2) !== '@' + name) return; // left meanwhile
      if (uid) location.replace(`#/u/${encodeURIComponent(uid)}`);
      else root.innerHTML = `<div class="screen"><p class="meta">${t('noSuchUser', `<bdi>${escapeHtml(name)}</bdi>`)}</p></div>`;
    },
  }),
};

// A shared link opened before signing in (#/@lina or #/u/<id>): kept, so
// that after signing in (and choosing a username) you land on that page.
const OPEN_AFTER = 'thenwhat.openAfter';
// thenwhat.web.app/follow/lina normally loads public/follow.html, which
// moves on to #/@lina. If the app itself opened at that address, do the same.
if (location.pathname.startsWith('/follow/')) {
  const who = location.pathname.slice('/follow/'.length).split('/')[0];
  history.replaceState(null, '', `/${location.search}#/@${who}`);
}
const FROM_LINK = 'thenwhat.fromLink';
const isPersonLink = (hash) => /^#\/(@|u\/)/.test(hash || '');
function openAfterSignIn() {
  const hash = sessionStorage.getItem(OPEN_AFTER);
  sessionStorage.removeItem(OPEN_AFTER);
  if (!hash || location.hash === hash) return false;
  location.replace(hash); // hashchange draws it
  return true;
}

// ---- Drawing the screen --------------------------------------------------------
let authState = 'loading';

function currentRoute() {
  const path = location.hash.slice(1) || '/home';
  // "/goal/g1" → base "/goal", rest ["g1"]
  const [, first, ...rest] = path.split('/');
  // "#/" or "#" is home; an address that isn't a screen is "not found".
  if (first?.startsWith('@')) return { base: '/at', rest: [decodeURIComponent(first.slice(1))] };
  const base = !first ? '/home' : routes['/' + first] ? '/' + first : '/notfound';
  return { base, rest: rest.map(decodeURIComponent) };
}

// Shown if Firestore won't send the goals (no connection on first use, or
// the security rules aren't published yet).
function loadErrorScreen(err) {
  return `
  <div class="screen">
    <h1 class="error-title">${t('appName')}</h1>
    <section class="card">
      <h3>${t('loadErrorTitle')}</h3>
      <p class="meta">${err?.code === 'permission-denied'
        ? t('loadErrorServer')
        : t('loadErrorNetwork')}${err?.code ? ` (${err.code})` : ''}</p>
      <button type="button" class="btn-primary retry">${t('tryAgain')}</button>
      <button type="button" class="text-btn sign-out-error">${t('signOut')}</button>
    </section>
  </div>`;
}

function render({ onlyIfChanged = false } = {}) {
  // On a phone, in the browser: "Add to your home screen" comes first
  // (with a link to carry on in the browser). See install.js.
  // Came from a shared link (signed out): straight to that person, no
  // install page this visit (installing would open Home and lose the link;
  // Settings still offers it).
  if (isPersonLink(location.hash)) sessionStorage.setItem(FROM_LINK, '1');
  if (shouldShowInstall() && currentRoute().base !== '/privacy' && !sessionStorage.getItem(FROM_LINK)) {
    if (lastBase === 'install') return; // already showing it
    const draw = () => {
      lastBase = 'install';
      app.innerHTML = renderInstall();
      mountInstall(app, { draw, done: () => { lastBase = ''; lastHtml = ''; render(); } });
    };
    draw();
    return;
  }
  if (isDeleting()) {
    app.innerHTML = `<div class="screen deleting" aria-live="polite"><p>${t('deleting')}</p></div>`;
    return;
  }
  if (authState === 'signedIn' && !hasData() && getLoadError()) {
    app.innerHTML = loadErrorScreen(getLoadError());
    app.querySelector('.retry').addEventListener('click', () => location.reload());
    app.querySelector('.sign-out-error').addEventListener('click', () => signOut());
    return;
  }
  if (authState === 'loading' || (authState === 'signedIn' && !hasData())) {
    // Keep the jar that's already animating (from index.html) instead of restarting it.
    if (!app.querySelector(':scope > .loader')) app.innerHTML = loadingScreen();
    return;
  }
  if (authState === 'signedOut') {
    if (isPersonLink(location.hash)) {
      sessionStorage.setItem(OPEN_AFTER, location.hash);
      if (!sessionStorage.getItem(PREVIEW_DONE)) {
        lastBase = 'preview';
        app.innerHTML = renderLinkPreview();
        mountLinkPreview(app, render);
        return;
      }
    }
    // The privacy page can be read before signing in.
    if (currentRoute().base === '/privacy') {
      show(renderPrivacy({ signedIn: false }));
      return;
    }
    if (currentRoute().base === '/notfound') {
      show(renderNotFound({ signedIn: false }));
      return;
    }
    app.innerHTML = renderSignIn();
    mountSignIn(app, render);
    // Just deleted an account: say goodbye (until the next sign-in).
    if (sessionStorage.getItem(GOODBYE)) {
      const el = app.querySelector('.signin-error');
      el.textContent = t('goodbye');
      el.classList.add('goodbye');
      el.hidden = false;
    }
    return;
  }
  const { base, rest } = currentRoute();
  // A new account (or one from before usernames): choose a username first.
  // Not a route: whatever address you're on, this screen comes first.
  if (needsUsername() && base !== '/privacy') {
    if (lastBase === 'setup') return; // already showing it
    lastHtml = '';
    lastBase = 'setup';
    show(renderProfile({ setup: true }));
    // Done: Home, unless you came from a shared link (then that page).
    mountProfile(app, { leaveTo: () => { if (!sessionStorage.getItem(OPEN_AFTER) && !isPersonLink(location.hash)) location.replace('#/home'); } });
    return;
  }
  // Signed in from a shared link, with a username: go to that page now.
  if (sessionStorage.getItem(OPEN_AFTER) && meIsKnown() && openAfterSignIn()) return;
  const screen = routes[base](rest);
  const { html, mount } = typeof screen === 'string' ? { html: screen } : screen;

  // A redraw because data arrived, with nothing visible changed: leave the
  // page alone, so nothing flickers and a click in progress isn't lost.
  if (onlyIfChanged && html === lastHtml && base === lastBase) return;
  lastHtml = html;
  lastBase = base;

  show(html);
  mount?.(app);
  maybeStartTour();
}

// A brand-new account on the home screen: play the "How it works" trailer
// once. Checked after every draw and every data change, because the
// server's answer ("no goals") can arrive after home is already showing.
// The trailer shows the jar on a pretend August day, using the same
// "pretend it's another day" switch as the ?test slider.
configureTour({
  setDemoDate: (date) => { testDate = date; },
  redraw: () => render(),
});

// "New: profile banners", once per phone or computer, on Home, for people
// who already have a username (not over the tour, the new-year moment or
// another pop-up). "See banners" opens Your public page with the banner
// choices open (profile.js).
async function maybeBannerNews() {
  if (localStorage.getItem(BANNER_NEWS) || authState !== 'signedIn' || !hasData() || needsUsername()) return;
  if (currentRoute().base !== '/home' || tourRunning() || isBrandNew() || document.querySelector('.newyear, dialog[open]')) return;
  const me = getMe();
  if (!me || !Number.isInteger(me.goalCount)) return; // wait until the count is in
  localStorage.setItem(BANNER_NEWS, '1');
  const left = Math.max(0, BANNER_GOALS - me.goalCount);
  const go = await confirmDialog({
    title: t('bannerNewsTitle'),
    message: left ? t('bannerNewsLocked', num(left), left) : t('bannerNewsOpen'),
    confirmLabel: t('bannerNewsGo'),
    cancelLabel: t('notNow'),
  });
  if (go) { sessionStorage.setItem(OPEN_BANNER, '1'); location.hash = '#/profile'; }
}

function maybeStartTour() {
  // Not until we know about the username, and not over the username screen.
  if (authState === 'signedIn' && hasData() && !needsUsername() && currentRoute().base === '/home'
    && shouldAutoStart(isBrandNew())) startTour();
  else setTimeout(maybeBannerNews, 1200); // after the screen has settled
}
let lastHtml = '';
let lastBase = '';

// Put a screen's HTML on the page. The header bar is the same on every
// screen apart from a few details (which link is highlighted, the title),
// so instead of throwing it away and building a new one, we keep it and
// change only those details. The button under your mouse stays the same
// element: its hover look doesn't blink, and a click that is half done
// (mouse pressed, not yet released) still counts.
function show(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const newBar = tpl.content.firstElementChild;
  const oldBar = app.firstElementChild;
  if (newBar?.matches('header.topbar') && oldBar?.matches('header.topbar')) {
    patch(oldBar, newBar);
    newBar.remove();
    while (oldBar.nextSibling) oldBar.nextSibling.remove(); // the old screen below it
    app.append(tpl.content);                                // the new screen
  } else {
    app.replaceChildren(tpl.content);
  }
}

// Make element `from` look like element `to`, reusing what's the same.
// Walks both trees side by side: same tag → copy over changed attributes
// and look at the children; different → swap that piece for the new one.
function patch(from, to) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName) {
    from.replaceWith(to.cloneNode(true));
    return;
  }
  if (from.nodeType === Node.TEXT_NODE) {
    if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
    return;
  }
  if (from.nodeType !== Node.ELEMENT_NODE) return;
  for (const { name } of [...from.attributes]) {
    if (!to.hasAttribute(name)) from.removeAttribute(name);
  }
  for (const { name, value } of [...to.attributes]) {
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
  const a = [...from.childNodes];
  const b = [...to.childNodes];
  if (a.length !== b.length) {
    from.replaceChildren(...b.map((n) => n.cloneNode(true)));
    return;
  }
  a.forEach((node, i) => patch(node, b[i]));
}

// When goals change (here or on another device), redraw screens that show
// them. Not the goal editor or menu: that would wipe what you're typing.
let lastHadData = false;
function dataChanged() {
  // The language follows your account too, with two exceptions: a language
  // picked on the sign-in screen just now wins (and is saved), and an account
  // with no language yet gets this device's.
  let langChanged = false;
  if (hasData()) {
    const savedLang = getSavedLang();
    if (sessionStorage.getItem(LANG_PICKED) || !savedLang) {
      if (savedLang !== getLang()) saveLang(getLang());
      sessionStorage.removeItem(LANG_PICKED);
    } else if (savedLang !== getLang()) {
      setLang(savedLang);
      langChanged = true;
    }
  }

  const firstData = (!lastHadData && hasData()) || (!hasData() && getLoadError());
  lastHadData = hasData();
  // The username screen comes or goes (the server answered, or you saved one).
  const gateChanged = needsUsername() !== (lastBase === 'setup');
  // A shared link waiting for sign-in, and now we know about the username.
  const linkWaiting = sessionStorage.getItem(OPEN_AFTER) && meIsKnown() && !needsUsername();
  if (firstData || langChanged || gateChanged || linkWaiting) render();
  else if (['/home', '/jar', '/notifications', '/following', '/blocked', '/menu'].includes(currentRoute().base)) render({ onlyIfChanged: true });
  updateBell(app);
  maybeStartTour();
}

// Firebase tells us whenever someone signs in or out (and once at start-up).
onUser((user) => {
  if (user) {
    authState = 'signedIn';
    sessionStorage.removeItem(GOODBYE);
    startSync(user.uid, dataChanged);
    if (sessionStorage.getItem(DELETE_AFTER_REAUTH)) finishDeletion();
    else refreshPush(user.uid); // keep this device's notification address up to date
  } else {
    const wasSignedIn = authState === 'signedIn';
    authState = 'signedOut';
    stopSync();
    lastHadData = false;
    // So the next sign-in opens the main page, not the page you signed out
    // from. replaceState changes the address without adding a history step.
    if (wasSignedIn && location.hash && location.hash !== '#/home') {
      history.replaceState(null, '', location.pathname + location.search + '#/home');
      visited.length = 0;
      visited.push('#/home');
    }
  }
  render();
});

// Back from Google after confirming it's you, in the middle of deleting
// the account (see menu.js): finish the job.
async function finishDeletion() {
  sessionStorage.removeItem(DELETE_AFTER_REAUTH);
  try {
    if (await needsReauth()) return; // the confirmation didn't happen
    const done = deleteAccount();
    render();
    await done;
  } catch (err) {
    console.error('Deleting the account failed:', err);
  }
  render();
}

// If a redirect sign-in failed at Google, say so on the sign-in screen.
redirectError().then((err) => { if (err) showSignInError(app, err); });

// ---- Going back --------------------------------------------------------------
// A list of the screens visited in this visit, e.g. ['#/home', '#/jar', '#/menu'].
// When the new screen is the one before the current one, that was a step
// back (the browser's back button, or ours), so we drop the last entry.
const visited = [location.hash || '#/home'];
function trackVisit() {
  const hash = location.hash || '#/home';
  if (visited.length > 1 && visited[visited.length - 2] === hash) visited.pop();
  else if (visited[visited.length - 1] !== hash) visited.push(hash);
}

// Leaving a form (after Save or Delete): go to `hash` by stepping back in
// history if we came from there, so the form doesn't stay behind the back
// button. Otherwise go there, replacing the form's place in history.
function leaveTo(hash) {
  const i = visited.lastIndexOf(hash);
  if (i !== -1 && i < visited.length - 1) {
    const steps = i - (visited.length - 1); // e.g. -1 or -2
    visited.length = i + 1;
    history.go(steps);
  } else {
    // The form's place in history is taken by the new page, so it leaves
    // our list too (trackVisit adds the new page when the address changes).
    visited.pop();
    location.replace(hash);
  }
}

// Back buttons (class "js-back") go to the previous screen if there is one.
// If the app was opened straight on this screen, they follow their link
// instead (usually home).
document.addEventListener('click', (e) => {
  const link = e.target.closest('.js-back');
  if (link && visited.length > 1) {
    e.preventDefault();
    history.back();
  }
});

// Only jump to the top when moving to a different screen, not on a redraw.
window.addEventListener('hashchange', () => { trackVisit(); render(); window.scrollTo(0, 0); });

// A phone notification tapped while the app was already open (sw.js sends
// its link here): do what opening that link would do.
function openFromNotification(link) {
  let u;
  try { u = new URL(link, location.origin); } catch { return; }
  if (u.origin !== location.origin) return;
  if (u.searchParams.has('cheer')) markCheerOpen(u.searchParams.get('cheer'));
  if (u.searchParams.has('banner')) { sessionStorage.setItem(OPEN_BANNER, '1'); localStorage.setItem(BANNER_NEWS, '1'); }
  const hash = u.hash || '#/home';
  if (location.hash === hash) { render(); window.scrollTo(0, 0); } else location.hash = hash;
}
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type === 'open' && typeof e.data.link === 'string') openFromNotification(e.data.link);
});
render();

// ---- Working offline -----------------------------------------------------------
// The service worker (public/sw.js) saves the app's files so it opens without
// a connection. Only in the built app: while developing, a saved copy would
// hide the changes you just made.
async function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    // Tell it which files this visit has loaded, so it saves those too.
    const urls = performance.getEntriesByType('resource').map((e) => e.name)
      .filter((u) => u.startsWith(location.origin));
    reg.active?.postMessage({ type: 'cache', urls });
  } catch (err) {
    console.warn('Offline support is off:', err);
  }
}
window.addEventListener('load', registerServiceWorker);
