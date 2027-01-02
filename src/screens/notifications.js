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
import { pushState, pushChoices, setPush } from '../lib/push.js';
import { markCheerOpen } from '../components/cheerRain.js';
import { OPEN_BANNER } from './profile.js';

const BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>';
const BELL_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/><path d="M4 4l16 16"/></svg>';

// Phone notifications, at the top: one button turns on everything
// (follows, requests and reminders) for this device. Settings has the two
// separately.
function pushCard() {
  const state = pushState();
  const on = pushChoices(getUid());
  const anyOn = on.social || on.reminders;
  const why = { install: 'pushInstall', blocked: 'pushBlocked', unsupported: 'pushUnsupported', soon: 'pushSoon' }[state];
  if (why) return `<div class="card push-card is-off"><span class="push-icon">${BELL_OFF}</span><p class="meta">${t(why)}</p></div>`;
  // On: just a quiet line, so it doesn't get in the way. No "Turn off" here:
  // that's in Settings (menu.js).
  if (anyOn) {
    return `
    <div class="push-line">
      <span class="push-line-icon">${BELL}</span>
      <span class="meta">${t('pushOnTitle')}</span>
    </div>`;
  }
  return `
    <div class="card push-card ${anyOn ? 'is-on' : 'is-off'}">
      <span class="push-icon">${anyOn ? BELL : BELL_OFF}</span>
      <div class="push-words">
        <p class="push-title">${t(anyOn ? 'pushOnTitle' : 'pushOffTitle')}</p>
        <p class="meta">${t(anyOn ? 'pushOnText' : 'pushOffText')}</p>
      </div>
      <button type="button" class="small-btn push-toggle ${anyOn ? '' : 'is-primary'}" aria-pressed="${anyOn}">${t(anyOn ? 'pushTurnOff' : 'pushTurnOn')}</button>
      <p class="meta setting-error" role="alert" hidden>${t('settingFailed')}</p>
    </div>`;
}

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

// An announcement from Then What? itself (the admin page): the app's jar as
// the picture, the text as sent, and where tapping goes.
const JAR = '<span class="avatar small note-app" aria-hidden="true"><img src="/icon-192.png" alt=""></span>';
function newsRow(n) {
  let href = '#/home', banner = false, outside = false;
  try {
    const u = new URL(n.link, location.origin);
    outside = u.origin !== location.origin;
    href = outside ? (u.protocol === 'https:' ? u.href : '#/home') : (u.hash || '#/home');
    banner = !outside && u.searchParams.has('banner');
  } catch { /* home */ }
  return `
  <li>
    <a class="note-row ${n.read ? '' : 'is-new'}" href="${escapeHtml(href)}"${banner ? ' data-banner="1"' : ''}${outside ? ' target="_blank" rel="noopener"' : ''}>
      ${JAR}
      <span class="note-text"><span dir="auto">${escapeHtml(n.text || '')}</span><span class="meta">${dateFull(new Date(n.at))}</span></span>
    </a>
  </li>`;
}

function noteRow(n) {
  if (n.type === 'news') return newsRow(n);
  let text;
  let href = `#/u/${encodeURIComponent(n.from)}`;
  if (n.type === 'cheer') {
    const goal = getGoal(n.goal);
    text = goal ? t('cheeredYou', nameOf(n.from), `<bdi>${escapeHtml(goal.title)}</bdi>`) : t('cheeredYouGone', nameOf(n.from));
    if (goal) href = `#/goal/${encodeURIComponent(n.goal)}" data-cheer="${escapeHtml(n.goal)}`;
  } else if (n.type === 'stole') {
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
  const notes = getNotifications().filter((n) => n.type === 'news' || knownPerson(n.from) !== null);
  return `
  ${appHeader({ page: 'notifications', title: t('notifications'), back: '#/home' })}
  <div class="screen notes-screen">
    ${pageHeading(t('notifications'))}
    ${pushCard()}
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
  const who = [...getRequests().map((r) => r.id), ...getNotifications().filter((n) => n.from).map((n) => n.from)];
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

  // Opening a cheer rains claps on the goal page.
  // Opening the banners news opens the banner choices (profile.js).
  root.querySelectorAll('[data-banner]').forEach((a) => a.addEventListener('click', () => sessionStorage.setItem(OPEN_BANNER, '1')));
  root.querySelectorAll('[data-cheer]').forEach((a) => a.addEventListener('click', () => markCheerOpen(a.dataset.cheer)));

  root.querySelector('.push-toggle')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.disabled = true;
    try {
      await setPush(me, { social: on, reminders: on });
      redraw();
    } catch (err) {
      if (err.message === 'blocked' || err.message === 'dismissed') { redraw(); return; }
      console.error('Phone notifications:', err);
      btn.disabled = false;
      root.querySelector('.push-card .setting-error, .push-line .setting-error').hidden = false;
    }
  });

  // Seen. A moment later, so the "new" dots show first.
  const notes = getNotifications();
  setTimeout(() => markRead(me, notes), 1500);
}
