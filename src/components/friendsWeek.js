/*
  "Friends this week" on the home page: who you follow worked on which
  goal this week (or last week), with a Cheer button.

  Where it comes from: each person's page copy of a goal has `week`, the
  latest week they answered Yes or A bit (store.js sharedWeek; never No,
  and nothing if they turned sharing off). We read the goals of everyone
  you follow (people/{uid}/goals), keep those whose week is this one or
  last, and count the cheers on each (people/{uid}/goals/{id}/cheers).

  It loads after the page is drawn (it's a few small reads), and is kept
  for a minute so going back to home doesn't load it again.
*/
import { getUid, getFollowing } from '../lib/store.js';
import { friendsWeeks, knownPerson, loadPeople, cheer, uncheer } from '../lib/social.js';
import { weekOf, openWeek } from '../lib/weeks.js';
import { avatar } from './avatar.js';
import { escapeHtml } from '../lib/html.js';
import { t, num } from '../lib/i18n.js';

const SHOWN = 3; // rows before "Show all"
const CLAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 11.5 6 9a1.4 1.4 0 0 0-2 2l5.5 5.5a5 5 0 0 0 7 0l1-1a5 5 0 0 0 0-7L13 4a1.4 1.4 0 0 0-2 2l2 2"/><path d="M11 6 9.5 4.5a1.4 1.4 0 0 0-2 2L10 9"/><path d="M15 2.5 15.5 1M18.5 4l1.2-1M20 7.5l1.5-.3"/></svg>';

let cache = null;   // { key, at, rows }
let showAll = false;

const keyFor = (today) => `${getUid()}|${getFollowing().join(',')}|${openWeek(today)}`;

function row(r, now) {
  const p = knownPerson(r.person);
  const name = p ? `<bdi>${escapeHtml(p.name)}</bdi>` : '…';
  const title = `<bdi>${escapeHtml(r.goal.title)}</bdi>`;
  const href = `#/u/${encodeURIComponent(r.person)}`;
  const when = t(r.week.n === now ? 'friendThisWeek' : r.week.n === now - 1 ? 'friendLastWeek' : 'friend2Weeks');
  return `
    <li class="friend-row">
      <a class="friend-face" href="${href}" tabindex="-1" aria-hidden="true">${avatar(p, 'small')}</a>
      <div class="friend-words">
        <a class="friend-text" href="${href}">${t(r.week.a === 'yes' ? 'friendWorked' : 'friendWorkedBit', name, title)}</a>
        <span class="meta"><span class="wk-dot wk-dot-${r.week.a}" aria-hidden="true"></span>${when}${r.cheers ? ` · ${t('cheerCount', r.cheers)}` : ''}</span>
        ${r.week.note ? `<p class="friend-note" dir="auto">${escapeHtml(r.week.note)}</p>` : ''}
      </div>
      <button type="button" class="small-btn cheer-btn ${r.cheered ? 'is-primary' : ''}" aria-pressed="${r.cheered}"
        data-person="${escapeHtml(r.person)}" data-goal="${escapeHtml(r.goal.id)}" data-week="${r.week.n}">
        ${CLAP}<span>${t(r.cheered ? 'cheered' : 'cheer')}</span>
      </button>
    </li>`;
}

function inner(rows, today) {
  const now = weekOf(today);
  const list = showAll ? rows : rows.slice(0, SHOWN);
  return `
    <h2 class="label">${t('friendsTitle')}</h2>
    <ul class="friend-list">${list.map((r) => row(r, now)).join('')}</ul>
    ${rows.length > SHOWN && !showAll ? `<button type="button" class="text-btn friends-more">${t('friendsMore', num(rows.length))}</button>` : ''}`;
}

// Drawn with the page: what we already know (or an empty, hidden box).
export function friendsSection(today) {
  const rows = cache?.key === keyFor(today) ? cache.rows : [];
  return rows.length
    ? `<section class="card friends-week">${inner(rows, today)}</section>`
    : '<section class="card friends-week" hidden></section>';
}

export function mountFriends(root, today) {
  const el = root.querySelector('.friends-week');
  if (!el) return;
  const draw = () => {
    const rows = cache?.rows || [];
    el.hidden = !rows.length;
    el.innerHTML = rows.length ? inner(rows, today) : '';
  };

  el.addEventListener('click', async (e) => {
    if (e.target.closest('.friends-more')) { showAll = true; draw(); return; }
    const btn = e.target.closest('.cheer-btn');
    if (!btn) return;
    const r = cache.rows.find((x) => x.person === btn.dataset.person && x.goal.id === btn.dataset.goal);
    const on = !r.cheered;
    r.cheered = on; r.cheers += on ? 1 : -1; // show it straight away
    draw();
    try {
      await (on ? cheer : uncheer)(getUid(), r.person, r.goal.id, r.week.n);
    } catch (err) {
      console.error('Cheering failed:', err);
      r.cheered = !on; r.cheers += on ? -1 : 1;
      draw();
    }
  });

  const key = keyFor(today);
  if (cache?.key === key && Date.now() - cache.at < 60_000) return;
  const now = weekOf(today), open = openWeek(today);
  const following = getFollowing();
  if (!following.length) { cache = { key, at: Date.now(), rows: [] }; draw(); return; }
  friendsWeeks(getUid(), following, [open, open - 1].filter((n) => n >= 1)).then(async (rows) => {
    await loadPeople(rows.map((r) => r.person));
    cache = { key, at: Date.now(), rows };
    if (el.isConnected) draw();
  }).catch((err) => console.warn('Friends this week:', err));
}
