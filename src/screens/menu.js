/*
  Account menu (#/menu): who's signed in, Light / Dark / Automatic,
  links to the letter and share image, and Sign out.
*/
import { auth } from '../lib/firebase.js';
import { signOut } from '../lib/auth.js';
import { getThemeChoice, setThemeChoice } from '../lib/theme.js';
import { saveTheme } from '../lib/store.js';
import { escapeHtml } from '../lib/html.js';
import { confirmDialog } from '../components/dialog.js';

const back = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`;
const chevron = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;

const THEMES = [
  { value: 'auto', label: 'Automatic' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function renderMenu() {
  const user = auth.currentUser;
  const choice = getThemeChoice();
  const themeButtons = THEMES.map((t) => `
    <label class="seg">
      <input type="radio" name="theme" value="${t.value}" ${choice === t.value ? 'checked' : ''}>
      <span>${t.label}</span>
    </label>`).join('');

  return `
  <div class="screen menu-screen">
    <header class="app-bar">
      <a class="icon-btn" href="#/home" aria-label="Back to home">${back}</a>
      <h1>Account</h1>
      <span class="app-bar-spacer"></span>
    </header>

    <section class="card account-card">
      <p class="account-name">${escapeHtml(user?.displayName || 'Signed in')}</p>
      <p class="meta">${escapeHtml(user?.email || '')}</p>
    </section>

    <fieldset class="menu-section">
      <legend class="label">Appearance</legend>
      <div class="segmented">${themeButtons}</div>
      <p class="meta">Automatic follows your phone's setting.</p>
    </fieldset>

    <nav class="card menu-list" aria-label="More">
      <a class="menu-row" href="#/letter"><span>Letter to future me</span>${chevron}</a>
      <a class="menu-row" href="#/share"><span>Share my 2027 goals</span>${chevron}</a>
    </nav>

    <button type="button" class="text-btn sign-out">Sign out</button>
  </div>`;
}

export function mountMenu(root) {
  root.querySelectorAll('input[name="theme"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      setThemeChoice(radio.value); // this device, instantly
      saveTheme(radio.value);      // your account, so other devices follow
    });
  });

  root.querySelector('.sign-out').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Sign out?',
      message: 'Your goals stay saved in your account. Sign in again to see them.',
      confirmLabel: 'Sign out',
    });
    if (ok) await signOut(); // main.js notices and shows the sign-in screen
  });
}
