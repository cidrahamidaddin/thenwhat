/*
  Search (#/search): find people by username.

  It asks the server a short moment after you stop typing (not on every
  key), and only the answer to the latest question is shown. What you
  typed is remembered, so coming back from someone's page shows the same
  results. People you follow say "Following" ("Requested" while a
  private account hasn't answered yet).
*/
import { searchPeople, relationTo } from '../lib/social.js';
import { getUid, getFollowing } from '../lib/store.js';
import { avatar } from '../components/avatar.js';
import { appHeader, pageHeading } from '../components/header.js';
import { escapeHtml } from '../lib/html.js';
import { t } from '../lib/i18n.js';
import { usingEmulator } from '../lib/firebase.js';
import { tourRunning } from '../components/tour.js';

// A one-time tip the first time someone opens search: the box is lit up,
// the rest dims (the same spotlight as the "How it works" tour), and a
// card explains what search is for. Tests use the emulator; they see it
// only with ?searchtip.
const TIP_SEEN = 'thenwhat.searchTipSeen';
function showTip(input) {
  const form = input.closest('.search-form');
  const box = form.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'tour search-tip';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-labelledby', 'search-tip-title');
  layer.innerHTML = `
    <div class="tour-spot" style="left:${box.left - 6}px;top:${box.top - 6}px;width:${box.width + 12}px;height:${box.height + 12}px"></div>
    <div class="tour-card show" style="top:${box.bottom + 18}px">
      <h2 class="tour-heading" id="search-tip-title">${t('searchTipTitle')}</h2>
      <p class="tour-text">${t('searchTipText')}</p>
      <div class="tour-actions"><span></span><button type="button" class="tour-next">${t('gotIt')}</button></div>
    </div>`;
  const close = () => {
    localStorage.setItem(TIP_SEEN, '1');
    document.removeEventListener('keydown', onKey);
    layer.remove();
    input.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  // Any tap closes it, on the card or the dimmed page.
  layer.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  document.body.append(layer);
  layer.querySelector('.tour-next').focus();
}

export const lockIcon = `<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
const chevron = `<svg class="dir" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;

let lastText = '';

// One person in a list: picture, username, a lock if the account is
// private, and an optional note on the right (like "Following").
export function personRow(person, note = '') {
  return `
  <a class="person-row" href="#/u/${encodeURIComponent(person.uid)}">
    ${avatar(person, 'small')}
    <bdi class="person-name">${escapeHtml(person.name)}</bdi>
    ${person.private ? `${lockIcon}<span class="visually-hidden">${t('privateAccount')}</span>` : ''}
    ${note ? `<span class="meta">${note}</span>` : ''}
    ${chevron}
  </a>`;
}

export function renderSearch() {
  return `
  ${appHeader({ page: 'search', title: t('findPeople'), back: '#/home' })}
  <div class="screen search-screen">
    ${pageHeading(t('findPeople'))}
    <form class="search-form" role="search" onsubmit="return false">
      <input type="search" name="q" dir="auto" autocomplete="off" autocapitalize="off" spellcheck="false"
             placeholder="${t('searchPlaceholder')}" aria-label="${t('searchPlaceholder')}" value="${escapeHtml(lastText)}">
    </form>
    <p class="meta search-status" aria-live="polite"></p>
    <div class="card person-list" hidden></div>
  </div>`;
}

export function mountSearch(root) {
  const input = root.querySelector('.search-form input');
  const status = root.querySelector('.search-status');
  const list = root.querySelector('.person-list');
  let timer = null;
  let asked = 0;

  async function run() {
    const text = input.value.trim();
    lastText = input.value;
    const n = ++asked;
    if (!text) {
      list.hidden = true;
      status.textContent = t('searchHint');
      return;
    }
    try {
      const found = await searchPeople(text);
      if (n !== asked || !input.isConnected) return; // a newer search, or we left
      // Draw the results straight away. Your own account says so; people
      // you follow say "Following". Your following list (store.js) also
      // holds waiting requests: a public account can only be a follow, but
      // for a private one the server is asked, and the label added after.
      const me = getUid();
      const mine = new Set(getFollowing());
      const note = (p) => {
        if (p.uid === me) return t('yourAccount');
        return mine.has(p.uid) && !p.private ? t('followingBtn') : '';
      };
      list.innerHTML = found.map((p) => personRow(p, note(p))).join('');
      list.hidden = !found.length;
      found.filter((p) => mine.has(p.uid) && p.private).forEach(async (p) => {
        const rel = await relationTo(me, p.uid).catch(() => 'none');
        const label = { following: t('followingBtn'), requested: t('requestedBtn') }[rel];
        if (n !== asked || !label) return;
        const row = list.querySelector(`a[href="#/u/${encodeURIComponent(p.uid)}"]`);
        if (row) row.outerHTML = personRow(p, label);
      });
      status.textContent = found.length ? '' : t('noResults');
    } catch (err) {
      if (n !== asked) return;
      console.error('Search failed:', err);
      status.textContent = t('searchFailed');
    }
  }

  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 300); });
  run();
  const testing = usingEmulator && !new URLSearchParams(location.search).has('searchtip');
  if (!localStorage.getItem(TIP_SEEN) && !testing && !tourRunning()) { showTip(input); return; }
  // Straight to typing on a laptop; on a phone the keyboard would cover
  // the results you came back to, so only when the box is empty.
  if (!input.value) input.focus();
}
