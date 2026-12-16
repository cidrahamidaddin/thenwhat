/*
  Blocked accounts (#/blocked), from the account menu (the row shows only
  once you've blocked someone). Each person has an Unblock button.
  The list comes from people/{you}/blocked (store.js); unblocking removes
  them from it, and main.js redraws this screen when the list changes.
*/
import { getUid, getBlockedIds } from '../lib/store.js';
import { getPerson, knownPerson, unblock } from '../lib/social.js';
import { avatar } from '../components/avatar.js';
import { appHeader, pageHeading } from '../components/header.js';
import { escapeHtml } from '../lib/html.js';
import { t } from '../lib/i18n.js';

const row = (id) => {
  const person = knownPerson(id);
  return `
  <div class="person-row blocked-row" data-uid="${escapeHtml(id)}">
    ${avatar(person, 'small')}
    <bdi class="person-name">${escapeHtml(person?.name || t('goneAccount'))}</bdi>
    <button type="button" class="small-btn unblock-btn">${t('unblock')}</button>
  </div>`;
};

export function renderBlocked() {
  const ids = getBlockedIds();
  return `
  ${appHeader({ title: t('blockedAccounts'), back: '#/menu' })}
  <div class="screen following-screen blocked-screen">
    ${pageHeading(t('blockedAccounts'))}
    ${ids.length
      ? `<p class="meta blocked-help">${t('blockedHelp')}</p><div class="card person-list">${ids.map(row).join('')}</div>`
      : `<p class="meta notes-empty">${t('blockedEmpty')}</p>`}
  </div>`;
}

export async function mountBlocked(root, redraw) {
  const list = root.querySelector('.person-list');
  if (!list) return;
  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('.unblock-btn');
    if (!btn) return;
    btn.disabled = true;
    try {
      await unblock(getUid(), btn.closest('.blocked-row').dataset.uid);
    } catch (err) {
      console.error('Unblock failed:', err);
      btn.disabled = false;
    }
  });
  // Names we haven't fetched yet: fetch them, then draw again.
  const missing = getBlockedIds().filter((id) => knownPerson(id) === undefined);
  if (missing.length) {
    await Promise.all(missing.map((id) => getPerson(id).catch(() => null)));
    if (list.isConnected) redraw({ onlyIfChanged: true });
  }
}
