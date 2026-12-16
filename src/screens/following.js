/*
  People you follow (#/following), from your account page.

  The list comes from users/{you}/following (store.js), which also holds
  requests still waiting. mount() checks each person: "Requested" if they
  haven't answered yet, and if they declined, they're taken off the list.
*/
import { getUid, getFollowing } from '../lib/store.js';
import { getPerson, knownPerson, relationTo, forgetStale } from '../lib/social.js';
import { personRow } from './search.js';
import { appHeader, pageHeading } from '../components/header.js';
import { escapeHtml } from '../lib/html.js';
import { t } from '../lib/i18n.js';

export function renderFollowing() {
  const ids = getFollowing();
  return `
  ${appHeader({ title: t('peopleYouFollow'), back: '#/menu' })}
  <div class="screen following-screen">
    ${pageHeading(t('peopleYouFollow'))}
    ${ids.length
      ? `<div class="card person-list following-list" aria-busy="true"></div>`
      : `<p class="meta notes-empty">${t('followingEmpty')}</p><a class="import-link" href="#/search">${t('findPeople')}</a>`}
  </div>`;
}

export async function mountFollowing(root) {
  const list = root.querySelector('.following-list');
  if (!list) return;
  const me = getUid();
  // Each person is checked on their own, and their row drawn as soon as
  // they're known, so one slow answer never leaves the whole list blank.
  const ids = getFollowing();
  list.innerHTML = ids.map((id) => `<div class="following-slot" data-uid="${escapeHtml(id)}"></div>`).join('');
  list.removeAttribute('aria-busy');
  let shown = 0;
  await Promise.all(ids.map(async (id) => {
    const slot = list.querySelector(`.following-slot[data-uid="${CSS.escape(id)}"]`);
    try {
      const [person, relation] = await Promise.all([knownPerson(id) || getPerson(id), relationTo(me, id)]);
      if (!person || relation === 'none' || relation === 'blockedYou') { forgetStale(me, id).catch(() => {}); slot?.remove(); return; }
      if (slot) { slot.outerHTML = personRow(person, relation === 'requested' ? t('requestedBtn') : ''); shown++; }
    } catch { slot?.remove(); }
  }));
  if (list.isConnected && !shown) list.outerHTML = `<p class="meta notes-empty">${t('followingEmpty')}</p>`;
}
