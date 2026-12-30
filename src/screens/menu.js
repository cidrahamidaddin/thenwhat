/*
  Account menu (#/menu): who's signed in, the people you follow (and
  block), links to the letter, share image, tour and Settings, and Sign out.

  Settings (#/settings): Light / Dark / Automatic, English / Arabic, and
  Delete account at the bottom, away from everyday buttons.
*/
import { startTour } from '../components/tour.js';
import { desktopInstall, promptInstall } from './install.js';
import { auth } from '../lib/firebase.js';
import { signOut } from '../lib/auth.js';
import { pushState, pushChoices, setPush } from '../lib/push.js';
import { getThemeChoice, setThemeChoice } from '../lib/theme.js';
import { saveLang, getMe, getBlockedIds, sharesWeeks, setShareWeeks } from '../lib/store.js';
import { avatar } from '../components/avatar.js';
import { t, num, getLang, setLang } from '../lib/i18n.js';
import { YEAR } from '../lib/dates.js';
import { escapeHtml } from '../lib/html.js';
import { confirmDialog } from '../components/dialog.js';
import { needsReauth, confirmIdentity, deleteAccount, DELETE_AFTER_REAUTH } from '../lib/account.js';
import { appHeader, pageHeading } from '../components/header.js';
import { credit } from '../components/credit.js';
import { isAdmin } from './admin.js';

const chevron = `<svg class="dir" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;

const THEMES = [
  { value: 'auto', label: 'themeAuto' },
  { value: 'light', label: 'themeLight' },
  { value: 'dark', label: 'themeDark' },
];

// Each language is always written in itself, so anyone can find theirs.
const LANGS = [
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'العربية' },
];

export function renderMenu() {
  const user = auth.currentUser;
  const me = getMe(); // your public profile, or null before you pick a username
  const blocked = getBlockedIds().length;

  return `
  ${appHeader({ page: 'menu', title: t('accountTitle'), back: '#/home' })}
  <div class="screen menu-screen">
    ${pageHeading(t('accountTitle'))}

    <a class="card account-card profile-link" href="#/profile">
      ${avatar(me)}
      <span class="profile-link-text">
        <span class="account-name"><bdi>${escapeHtml(me?.name || t('pickUsername'))}</bdi></span>
        <span class="meta">${me ? t('editPublicPage') : t('pickUsernameHelp')}</span>
        <span class="meta account-email">${escapeHtml(user?.email || '')}</span>
      </span>
      ${chevron}
    </a>

    ${me ? `
    <nav class="card menu-list" aria-label="${t('people')}">
      <a class="menu-row" href="#/following"><span>${t('peopleYouFollow')}</span>${chevron}</a>
      ${blocked ? `<a class="menu-row" href="#/blocked"><span>${t('blockedAccounts')}</span>${chevron}</a>` : ''}
    </nav>` : ''}

    <nav class="card menu-list" aria-label="${t('more')}">
      <a class="menu-row" href="#/letter"><span>${t('letterTitle')}</span>${chevron}</a>
      <a class="menu-row" href="#/share"><span>${t('shareGoals', num(YEAR))}</span>${chevron}</a>
      <a class="menu-row tour-replay" href="#/home"><span>${t('tourReplay')}</span>${chevron}</a>
      <a class="menu-row" href="#/settings"><span>${t('settings')}</span>${chevron}</a>
      <button type="button" class="menu-row install-row" ${desktopInstall() ? '' : 'hidden'}><span>${t('installComputer')}</span>${chevron}</button>
    </nav>

    ${isAdmin() ? `<nav class="card menu-list" aria-label="Admin">
      <a class="menu-row" href="#/admin"><span>Sign-ups (only you see this)</span>${chevron}</a>
    </nav>` : ''}

    <button type="button" class="text-btn sign-out">${t('signOut')}</button>
    ${credit()}
  </div>`;
}

export function mountMenu(root) {
  // Install on this computer: shown when this browser can do it.
  const installRow = root.querySelector('.install-row');
  const update = () => { if (installRow.isConnected) installRow.hidden = !desktopInstall(); };
  window.addEventListener('installchange', update);
  installRow.addEventListener('click', async () => {
    if (desktopInstall() === 'prompt') await promptInstall();
    else await confirmDialog({ title: t('installComputer'), message: t('installSafariMac'), cancelLabel: null });
  });

  // Play the "How it works" trailer again.
  root.querySelector('.tour-replay').addEventListener('click', (e) => {
    e.preventDefault();
    startTour();
  });

  root.querySelector('.sign-out').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: t('signOutTitle'),
      message: t('signOutMessage'),
      confirmLabel: t('signOut'),
    });
    if (ok) await signOut(); // main.js notices and shows the sign-in screen
  });
}

export function renderSettings() {
  const choice = getThemeChoice();
  const themeButtons = THEMES.map((th) => `
    <label class="seg">
      <input type="radio" name="theme" value="${th.value}" ${choice === th.value ? 'checked' : ''}>
      <span>${t(th.label)}</span>
    </label>`).join('');
  const lang = getLang();
  const langButtons = LANGS.map((l) => `
    <label class="seg">
      <input type="radio" name="lang" value="${l.value}" ${lang === l.value ? 'checked' : ''}>
      <span lang="${l.value}">${l.label}</span>
    </label>`).join('');

  return `
  ${appHeader({ title: t('settings'), back: '#/menu' })}
  <div class="screen menu-screen settings-screen">
    ${pageHeading(t('settings'))}

    <fieldset class="menu-section">
      <legend class="label">${t('appearance')}</legend>
      <div class="segmented">${themeButtons}</div>
      <p class="meta">${t('themeHelp')}</p>
    </fieldset>

    <fieldset class="menu-section">
      <legend class="label">${t('language')}</legend>
      <div class="segmented two" dir="ltr">${langButtons}</div>
    </fieldset>

    ${pushSection()}

    <section class="menu-section push-section">
      <h2 class="label">${t('sharingTitle')}</h2>
      <label class="switch-row">
        <span class="switch-text">
          <span class="switch-title">${t('shareWeeksTitle')}</span>
          <span class="meta">${t('shareWeeksHelp')}</span>
        </span>
        <input type="checkbox" role="switch" class="share-weeks-switch" ${sharesWeeks() ? 'checked' : ''}>
      </label>
    </section>

    <button type="button" class="text-btn delete-account">${t('deleteAccount')}</button>
  </div>`;
}

// Phone notifications: a switch, or why it can't be turned on here.
function pushSection() {
  const state = pushState();
  const on = pushChoices(auth.currentUser.uid);
  const why = { install: 'pushInstall', blocked: 'pushBlocked', unsupported: 'pushUnsupported', soon: 'pushSoon' }[state];
  const row = (kind, title, help) => `
      <label class="switch-row">
        <span class="switch-text">
          <span class="switch-title">${t(title)}</span>
          <span class="meta">${t(help)}</span>
        </span>
        <input type="checkbox" role="switch" class="push-switch" data-kind="${kind}" ${on[kind] && !why ? 'checked' : ''} ${why ? 'disabled' : ''}>
      </label>`;
  return `
    <section class="menu-section push-section">
      <h2 class="label">${t('pushTitle')}</h2>
      ${row('social', 'pushSocial', 'pushSocialHelp')}
      ${row('reminders', 'pushReminders', 'pushRemindersHelp')}
      <p class="meta push-why">${why ? t(why) : t('pushDevice')}</p>
      <p class="meta setting-error" role="alert" hidden>${t('settingFailed')}</p>
    </section>`;
}

// redraw() draws the screen again, used after the language changes.
export function mountSettings(root, redraw) {
  root.querySelectorAll('input[name="theme"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      // Light/dark is kept per device (not on your account): your phone can
      // follow its own dark mode while your laptop stays light.
      setThemeChoice(radio.value);
    });
  });

  root.querySelector('.share-weeks-switch').addEventListener('change', (e) => setShareWeeks(e.target.checked));

  // Phone notifications: either switch asks for permission the first time.
  root.querySelectorAll('.push-switch').forEach((sw) => sw.addEventListener('change', async () => {
    const uid = auth.currentUser.uid;
    const error = root.querySelector('.push-section .setting-error');
    error.hidden = true;
    const switches = [...root.querySelectorAll('.push-switch')];
    const choices = Object.fromEntries(switches.map((s) => [s.dataset.kind, s.checked]));
    switches.forEach((s) => { s.disabled = true; });
    try {
      await setPush(uid, choices);
      redraw(); // shows the switches as they really are now
    } catch (err) {
      if (err.message === 'blocked' || err.message === 'dismissed') { redraw(); return; }
      console.error('Phone notifications:', err);
      const now = pushChoices(uid);
      switches.forEach((s) => { s.checked = now[s.dataset.kind]; s.disabled = false; });
      error.hidden = false;
    }
  }));

  root.querySelectorAll('input[name="lang"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      setLang(radio.value);   // this device: flips the page direction
      saveLang(radio.value);  // your account, so other devices follow
      redraw();               // draw the menu again in the new language
    });
  });

  // Delete account: two "are you sure?"s, then (if Google wants it) signing
  // in again, then everything goes.
  root.querySelector('.delete-account').addEventListener('click', async () => {
    const sure = await confirmDialog({
      title: t('deleteTitle1'), message: t('deleteMsg1'),
      confirmLabel: t('deleteGo'), cancelLabel: t('deleteStay'), danger: true,
    });
    if (!sure) return;
    const reallySure = await confirmDialog({
      title: t('deleteTitle2'), message: t('deleteMsg2'),
      confirmLabel: t('deleteYes'), cancelLabel: t('deleteKeep'), danger: true,
    });
    if (!reallySure) return;
    if (!navigator.onLine) {
      await confirmDialog({ title: t('deleteAccount'), message: t('deleteOffline'), cancelLabel: null });
      return;
    }
    try {
      if (await needsReauth()) {
        const go = await confirmDialog({
          title: t('deleteReauthTitle'), message: t('deleteReauthMsg'), confirmLabel: t('deleteReauthGo'),
        });
        if (!go) return;
        await confirmIdentity(); // on the hosted site the page leaves for Google here
      }
      const done = deleteAccount();
      redraw(); // shows "Deleting your account…"
      await done;
      redraw();
    } catch (err) {
      sessionStorage.removeItem(DELETE_AFTER_REAUTH);
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') return;
      console.error('Deleting the account failed:', err);
      await confirmDialog({ title: t('deleteAccount'), message: t('deleteFailed'), cancelLabel: null });
      location.reload();
    }
  });
}
