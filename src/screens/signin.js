/*
  Sign-in screen: shown to anyone who isn't signed in.
*/
import { jarSvg } from '../components/jar.js';
import { signIn } from '../lib/auth.js';
import { t, num, getLang, setLang } from '../lib/i18n.js';
import { YEAR } from '../lib/dates.js';
import { credit } from '../components/credit.js';

const googleLogo = `<svg viewBox="0 0 48 48" aria-hidden="true" class="g-logo">
  <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z"/>
  <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/>
  <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z"/>
  <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/>
</svg>`;

export function renderSignIn() {
  return `
  <div class="screen signin">
    ${getLang() === 'ar'
      ? '<button type="button" class="lang-switch" data-lang="en" lang="en">English</button>'
      : '<button type="button" class="lang-switch" data-lang="ar" lang="ar">العربية</button>'}
    <div class="signin-jar">${jarSvg({ day: 120, checkedIn: new Set([0, 1, 2]), label: t('signInJar') })}</div>
    <div class="signin-body">
      <h1 class="signin-title">${t('appName')}</h1>
      <p class="signin-tagline">${t('tagline')}</p>
      <p class="signin-text">${t('signInText', num(YEAR))}</p>
      <button class="btn-google" type="button">${googleLogo}<span>${t('continueGoogle')}</span></button>
      <p class="error signin-error" role="alert" hidden></p>
      ${credit()}
    </div>
  </div>`;
}

// Friendly words for the errors people actually hit.
function message(err) {
  if (!err) return '';
  switch (err?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return ''; // they closed the window themselves: no need to complain
    case 'auth/popup-blocked':
      return t('errPopupBlocked');
    case 'auth/network-request-failed':
      return t('errOffline');
    default:
      return t('errSignIn', err.code);
  }
}

export function showSignInError(root, err) {
  const el = root.querySelector('.signin-error');
  if (!el) return;
  el.textContent = message(err); // textContent shows text as-is, never as HTML
  el.hidden = !el.textContent;
}

// Remembered for this visit, so the language picked here is kept after sign-in
// even if the account was set to the other one (see main.js).
export const LANG_PICKED = 'thenwhat.langPicked';

// redraw() draws the screen again after switching language.
export function mountSignIn(root, redraw) {
  root.querySelector('.lang-switch').addEventListener('click', (e) => {
    setLang(e.currentTarget.dataset.lang);
    sessionStorage.setItem(LANG_PICKED, '1');
    redraw();
  });

  const btn = root.querySelector('.btn-google');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    showSignInError(root, null);
    try {
      await signIn(); // on success, main.js notices the new user and shows home
    } catch (err) {
      showSignInError(root, err);
    } finally {
      btn.disabled = false;
    }
  });
}
