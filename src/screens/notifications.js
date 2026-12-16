/*
  Notifications (#/notifications), behind the bell in the top bar:
    - follow requests waiting for your answer (Accept / Decline)
    - "X started following you", "X accepted your follow request"

  The lists come from store.js, which listens to the server, so they update
  by themselves. Names and pictures are fetched once per person (social.js);
  until they arrive, a plain placeholder shows. Opening this screen marks
  the notifications as seen, which clears the number on the bell.
*/
import { getUid, getRequests, getNotifications, getGoal } from '../lib/store.js';
import { knownPerson, loadPeople, accept, decline, markRead } from '../lib/social.js';
import { avatar } from '../components/avatar.js';
import { appHeader, pageHeading } from '../components/header.js';
import { escapeHtml } from '../lib/html.js';
import { t, dateFull } from '../lib/i18n.js';

const nameOf = (uid) => {
  const p = knownPerson(uid);
  return p ? `<bdi>${escapeHtml(p.name)}</bdi>` : (p === null ? t('goneAccount') : '…');
};

function requestRow({ id }) {
  return `
  <li class="note-row">
    <a class="note-who" href="#/u/${encodeURIComponent(id)}">${avatar(knownPerson(id), 'small')}<span>${nameOf(id)}</span></a>
    <div class="note-actions">
      <button type="button" class="small-btn is-primary accept-btn" data-uid="${escapeHtml(id)}">${t('accept')}</button>
      <button type="button" class="small-btn decline-btn" data-uid="${escapeHtml(id)}">${t('decline')}</button>
    </div>
  </li>`;
}

function noteRow(n) {
  let text;
  let href = `#/u/${encodeURIComponent(n.from)}`;
  if (n.type === 'stole') {
    // Your goal's title comes from your own goals (it isn't in the note).
    const goal = getGoal(n.goal);
    text = goal ? t('stoleGoal', nameOf(n.from), `<bdi>${escapeHtml(goal.title)}</bdi>`) : t('stoleGoalGone', nameOf(n.from));
    if (goal) href = `#/goal/${encodeURIComponent(n.goal)}`;
  } else {
    text = n.type === 'accepted' ? t('acceptedRequest', nameOf(n.from)) : t('startedFollowing', nameOf(n.from));
  }
  return `
  <li>
    <a class="note-row ${n.read ? '' : 'is-new'}" href="${href}">
      ${avatar(knownPerson(n.from), 'small')}
      <span class="note-text"><span>${text}</span><span class="meta">${dateFull(new Date(n.at))}</span></span>
    </a>
  </li>`;
}

export function renderNotifications() {
  const requests = getRequests();
  // Skip notes from accounts that were deleted.
  const notes = getNotifications().filter((n) => knownPerson(n.from) !== null);
  return `
  ${appHeader({ page: 'notifications', title: t('notifications'), back: '#/home' })}
  <div class="screen notes-screen">
    ${pageHeading(t('notifications'))}
    ${requests.length ? `
      <h2 class="notes-heading">${t('followRequests')}</h2>
      <ul class="card note-list">${requests.map(requestRow).join('')}</ul>` : ''}
    ${notes.length ? `<ul class="card note-list">${notes.map(noteRow).join('')}</ul>`
      : (requests.length ? '' : `<p class="meta notes-empty">${t('noNotifications')}</p>`)}
  </div>`;
}

// redraw: draws the screen again (once names arrive).
export function mountNotifications(root, redraw) {
  const me = getUid();
  const who = [...getRequests().map((r) => r.id), ...getNotifications().map((n) => n.from)];
  loadPeople(who).then((fetched) => { if (fetched) redraw(); });

  root.querySelectorAll('.accept-btn, .decline-btn').forEach((btn) => btn.addEventListener('click', async () => {
    const row = btn.closest('.note-row');
    row.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      await (btn.classList.contains('accept-btn') ? accept : decline)(me, btn.dataset.uid);
    } catch (err) {
      console.error('Answering the request failed:', err);
      row.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    }
  }));

  // Seen. A moment later, so the "new" dots show first.
  const notes = getNotifications();
  setTimeout(() => markRead(me, notes), 1500);
}
