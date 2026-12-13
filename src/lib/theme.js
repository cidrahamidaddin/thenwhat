/*
  Light / Dark / Automatic.

  The page gets data-theme="light" or data-theme="dark" on <html>, and
  tokens.css picks colors from that. "auto" follows the phone's setting
  and keeps following it if it changes (for example at sunset).

  The choice is kept in localStorage so the right colors show instantly on
  the next visit (see the small script in index.html), and in Firestore so
  it follows you to other devices.
*/
const KEY = 'thenwhat.theme';
const darkQuery = matchMedia('(prefers-color-scheme: dark)');

export function getThemeChoice() {
  return localStorage.getItem(KEY) || 'auto';
}

function apply() {
  const choice = getThemeChoice();
  const dark = choice === 'dark' || (choice === 'auto' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // The color of the iPhone status bar area
  document.querySelector('meta[name="theme-color"]').content = dark ? '#161718' : '#FAF6ED';
}

export function setThemeChoice(choice) {
  localStorage.setItem(KEY, choice);
  apply();
}

// When the phone switches between light and dark, follow it (in "auto").
darkQuery.addEventListener('change', apply);
apply();
