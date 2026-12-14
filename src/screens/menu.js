/*
  Account menu (#/menu): who's signed in, Light / Dark / Automatic,
  English / Arabic, links to the letter and share image, and Sign out.
*/
import { auth } from '../lib/firebase.js';
import { signOut } from '../lib/auth.js';
import { getThemeChoice, setThemeChoice } from '../lib/theme.js';
import { saveTheme, saveLang } from '../lib/store.js';
import { t, num, getLang, setLang } from '../lib/i18n.js';
import { YEAR } from '../lib/dates.js';
import { escapeHtml } from '../lib/html.js';
import { confirmDialog } from '../components/dialog.js';

const back = `<svg class="dir" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`;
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
  <div class="screen menu-screen">
    <header class="app-bar">
      <a class="icon-btn" href="#/home" aria-label="${t('backHome')}">${back}</a>
      <h1>${t('accountTitle')}</h1>
      <span class="app-bar-spacer"></span>
    </header>

    <section class="card account-card">
      <p class="account-name">${escapeHtml(user?.displayName || t('signedIn'))}</p>
      <p class="meta">${escapeHtml(user?.email || '')}</p>
    </section>

    <fieldset class="menu-section">
      <legend class="label">${t('appearance')}</legend>
      <div class="segmented">${themeButtons}</div>
      <p class="meta">${t('themeHelp')}</p>
    </fieldset>

    <fieldset class="menu-section">
      <legend class="label">${t('language')}</legend>
      <div class="segmented two">${langButtons}</div>
    </fieldset>

    <nav class="card menu-list" aria-label="${t('more')}">
      <a class="menu-row" href="#/letter"><span>${t('letterTitle')}</span>${chevron}</a>
      <a class="menu-row" href="#/share"><span>${t('shareGoals', num(YEAR))}</span>${chevron}</a>
    </nav>

    <button type="button" class="text-btn sign-out">${t('signOut')}</button>
  </div>`;
}

// redraw() draws the screen again, used after the language changes.
export function mountMenu(root, redraw) {
  root.querySelectorAll('input[name="theme"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      setThemeChoice(radio.value); // this device, instantly
      saveTheme(radio.value);      // your account, so other devices follow
    });
  });

  root.querySelectorAll('input[name="lang"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      setLang(radio.value);   // this device: flips the page direction
      saveLang(radio.value);  // your account, so other devices follow
      redraw();               // draw the menu again in the new language
    });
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
