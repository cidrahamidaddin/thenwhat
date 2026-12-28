/*
  "Add to your home screen": the first thing a phone sees in the browser.

  A website can't install itself, but it can tell how it was opened:
    - from the home screen, it runs "standalone" (no browser bars), and
      this screen is skipped
    - in the browser, this screen shows how to add it, with a small
      "Continue in the browser" link (remembered on this phone)

  iPhone: Apple only allows adding by hand (Share → Add to Home Screen),
  so we show the steps. Android (Chrome): the browser offers an install
  box. It announces that with a "beforeinstallprompt" event, which we keep
  so our Install button can open it.
  Apps like Instagram or TikTok open links in their own browser, which
  can't add anything to the home screen: we ask to open Safari/Chrome first.
  Laptops never see this screen.
*/
import { jarSvg } from '../components/jar.js';
import { usingEmulator } from '../lib/firebase.js';
import { t, getLang, setLang } from '../lib/i18n.js';

const SKIP = 'thenwhat.installSkip';
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const inAppBrowser = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\/|LinkedInApp|Twitter/i.test(ua);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// Android's install box, kept for our button (null until Chrome offers it).
let installEvent = null;
let installed = false;
let redraw = () => {};
// "installchange" tells the account page to show or hide its
// "Install on this computer" row.
const changed = () => window.dispatchEvent(new Event('installchange'));
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // don't show Chrome's own banner; our button opens it
  installEvent = e;
  redraw();
  changed();
});
window.addEventListener('appinstalled', () => { installed = true; installEvent = null; redraw(); changed(); });
// On a computer, Chrome and Edge move the open page into the new app's
// window as soon as it's installed: then go on into the app, instead of
// still showing this page inside it.
let finish = () => {};
matchMedia('(display-mode: standalone)').addEventListener('change', (e) => { if (e.matches) finish(); });

// Computers: Chrome and Edge offer the same install box as Android
// ('prompt'); Safari 17+ on a Mac can "Add to Dock" from its File menu
// ('safari'); Firefox can't install sites (null). Nothing once installed.
const isMacSafari = /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|OPR/.test(ua)
  && navigator.maxTouchPoints < 2 && Number((ua.match(/Version\/(\d+)/) || [])[1]) >= 17;
export function desktopInstall() {
  if (isIOS || isAndroid || standalone() || installed) return null;
  if (installEvent) return 'prompt';
  return isMacSafari ? 'safari' : null;
}
export async function promptInstall() {
  const e = installEvent;
  if (!e) return;
  e.prompt();
  await e.userChoice;
  installEvent = null;
  changed();
}

// Tests use the emulator; they see this screen only with ?install.
const testing = usingEmulator && !new URLSearchParams(location.search).has('install');

// Computers that can install it: Chrome and Edge, and Safari on a Mac.
// (Firefox can't, so it gets no install page.)
const isPhone = isIOS || isAndroid;
const isMac = /Macintosh/.test(ua);
const isEdge = /Edg\//.test(ua);
const isChrome = /Chrome\//.test(ua) && !isEdge && !/OPR\/|Firefox/.test(ua);
const computerCanInstall = !isPhone && (isChrome || isEdge || isMacSafari);

// The page after sign-in (once, until "Not now" or it's installed):
// phones, and computers that can install it.
export function shouldShowInstall() {
  let skipped = false;
  try { skipped = localStorage.getItem(SKIP) === '1'; } catch { /* private mode */ }
  return (isPhone || computerCanInstall) && !standalone() && !skipped && !testing;
}

const shareIcon = `<svg class="inline-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>`;
const plusIcon = `<svg class="inline-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;
const menuIcon = `<svg class="inline-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9"/></svg>`;
// Newer Safari (iOS 26) has a round ⋯ button next to the address bar instead.
const moreIcon = `<svg class="inline-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>`;
const dotsIcon = `<svg class="inline-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>`;

// On a computer: Chrome or Edge's own install box if it's ready, or else
// the way through their menu; Safari: File, Add to Dock.
function computerSteps() {
  if (installEvent) {
    return `<button type="button" class="btn-primary install-btn">${t('installButton')}</button>
       <p class="meta install-after">${t('installPcAfter')}</p>`;
  }
  const first = isMacSafari ? t('installSafari1') : isEdge ? t('installEdge1', dotsIcon) : t('installChrome1', dotsIcon);
  return `
      <ol class="install-steps">
        <li>${first}</li>
        <li>${t(isMacSafari ? 'installSafari2' : 'installPc2')}</li>
        <li>${t('installPcAfter')}</li>
      </ol>`;
}

function steps() {
  if (installed) return `<p class="install-done">${t(isPhone ? 'installDone' : isMac ? 'installDoneMac' : 'installDonePc')}</p>`;
  if (!isPhone) return computerSteps();
  if (inAppBrowser) {
    return `
      <ol class="install-steps">
        <li>${t('installInApp1', dotsIcon)}</li>
        <li>${t('installInApp2')}</li>
      </ol>
      <button type="button" class="btn-secondary copy-link">${t('copyLink')}</button>`;
  }
  if (isIOS) {
    // A website can't add itself, and the share menu a website can open
    // (navigator.share) leaves out "Add to Home Screen": only Safari's
    // own Share menu has it. So we show the way there.
    return `
      <ol class="install-steps">
        <li>${t('installIos1', moreIcon, menuIcon, shareIcon)}</li>
        <li>${t('installIos2', plusIcon)}</li>
        <li>${t('installIos3')}</li>
        <li>${t('installIos4')}</li>
      </ol>`;
  }
  // Android
  return installEvent
    ? `<button type="button" class="btn-primary install-btn">${t('installButton')}</button>
       <p class="meta install-after">${t('installAndroid3')}</p>`
    : `<ol class="install-steps">
        <li>${t('installAndroid1', dotsIcon)}</li>
        <li>${t('installAndroid2')}</li>
        <li>${t('installAndroid3')}</li>
      </ol>`;
}

export function renderInstall() {
  return `
  <div class="screen signin install-screen">
    ${getLang() === 'ar'
      ? '<button type="button" class="lang-switch" data-lang="en" lang="en">English</button>'
      : '<button type="button" class="lang-switch" data-lang="ar" lang="ar">العربية</button>'}
    <div class="signin-jar install-jar">${jarSvg({ day: 120, checkedIn: new Set([0, 1, 2]), label: t('signInJar') })}</div>
    <h1 class="signin-title">${t(isPhone ? 'installTitle' : 'installPcTitle')}</h1>
    <p class="signin-text">${t(isPhone ? 'installWhy' : 'installPcWhy')}</p>
    <div class="card install-card">${steps()}</div>
    <button type="button" class="text-btn install-skip">${t('installSkip')}</button>
  </div>`;
}

// draw(): shows the screen again (after a language switch, or when
// Android's install box becomes available). done(): carry on to the app.
export function mountInstall(root, { draw, done }) {
  redraw = () => { if (root.querySelector('.install-screen')) draw(); };
  finish = () => {
    if (!root.querySelector('.install-screen')) return;
    redraw = () => {};
    finish = () => {};
    done();
  };
  root.querySelector('.lang-switch').addEventListener('click', (e) => {
    setLang(e.currentTarget.dataset.lang);
    draw();
  });
  root.querySelector('.install-skip').addEventListener('click', () => {
    try { localStorage.setItem(SKIP, '1'); } catch { /* private mode */ }
    redraw = () => {};
    done();
  });
  root.querySelector('.install-btn')?.addEventListener('click', async () => {
    const e = installEvent;
    if (!e) return;
    e.prompt();
    await e.userChoice; // installed → "appinstalled" fires and we say so
    installEvent = null;
    draw();
  });
  const copy = root.querySelector('.copy-link');
  copy?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.origin + '/');
      copy.textContent = t('linkCopied');
    } catch {
      copy.textContent = location.origin.replace(/^https?:\/\//, '');
    }
  });
}
