/*
  Someone's page (#/u/<their id>): their picture, username, a Follow
  button, and the goals they chose to show.

  The page is drawn straight away with what we know, then mount() asks
  the server for the rest (their profile, whether you follow them, their
  goals) and fills it in.

  Private account and you don't follow it: the server refuses to send the
  goals (firestore.rules), and the page shows a lock instead.
  Your own page: a note that this is what others see, and a link to edit it.
*/
import { getUid, getStealCount, getRequests } from '../lib/store.js';
import {
  getPerson, knownPerson, relationTo, follow, unfollow, getPageGoals, startSteal, accept, decline,
} from '../lib/social.js';
import { goalCard } from './home.js';
import { lockIcon } from './search.js';
import { avatar } from '../components/avatar.js';
import { confirmDialog } from '../components/dialog.js';
import { appHeader, pageHeading } from '../components/header.js';
import { escapeHtml } from '../lib/html.js';
import { isComplete } from '../lib/goals.js';
import { t } from '../lib/i18n.js';

export function renderPerson(uid) {
  const person = knownPerson(uid);
  const name = person?.name ? escapeHtml(person.name) : '';
  return `
  ${appHeader({ title: name ? `<bdi>${name}</bdi>` : '', back: '#/search' })}
  <div class="screen person-screen" data-uid="${escapeHtml(uid)}">
    ${pageHeading(name ? `<bdi>${name}</bdi>` : t('loading'))}
    <section class="person-head">
      ${avatar(person, 'big')}
      <h2 class="person-title"><bdi>${name}</bdi></h2>
      <div class="person-action"></div>
    </section>
    <div class="person-body" aria-busy="true"></div>
  </div>`;
}

const stealIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;

// Someone else's goals get a "Steal this goal" button. On your own page,
// each goal says how many people stole it (only you see that).
const goalsHtml = (goals, mine) => {
  if (!goals.length) return `<p class="meta person-empty">${t('noPublicGoals')}</p>`;
  // Unfinished goals first, like on your own home screen.
  const sorted = [...goals.filter((g) => !isComplete(g)), ...goals.filter(isComplete)];
  const extra = (g) => {
    if (!mine) return `<button type="button" class="steal-btn" data-goal="${escapeHtml(g.id)}">${stealIcon}<span>${t('stealGoal')}</span></button>`;
    const n = getStealCount(g.id);
    return n ? `<p class="meta stolen-count">${t('stolenBy', n)}</p>` : '';
  };
  return `<h2 class="person-goals-title">${t('theirGoals')}</h2>
    <div class="goal-list">${sorted.map((g) => goalCard(g, { link: false, extra: extra(g) })).join('')}</div>`;
};

export function mountPerson(root) {
  const screen = root.querySelector('.person-screen');
  const uid = screen.dataset.uid;
  const me = getUid();
  const head = screen.querySelector('.person-head');
  const action = screen.querySelector('.person-action');
  const body = screen.querySelector('.person-body');
  let person = null;
  let relation = 'none';

  const fail = (key) => {
    body.innerHTML = `<p class="meta person-empty">${t(key)}</p>`;
    body.removeAttribute('aria-busy');
  };

  function drawHead() {
    head.querySelector('.avatar').outerHTML = avatar(person, 'big');
    head.querySelector('.person-title').innerHTML = `<bdi>${escapeHtml(person.name)}</bdi>`;
    // The phone's top bar shows the name too.
    const barTitle = root.querySelector('.topbar-title');
    if (barTitle) { barTitle.innerHTML = `<bdi>${escapeHtml(person.name)}</bdi>`; barTitle.hidden = false; }
    root.querySelector('.page-heading').innerHTML = `<bdi>${escapeHtml(person.name)}</bdi>`;
  }

  function drawAction() {
    if (uid === me) {
      action.innerHTML = `<p class="meta">${t('yourPageNote')}</p><a class="btn-secondary" href="#/profile">${t('editPage')}</a>`;
      return;
    }
    const label = { following: t('followingBtn'), requested: t('requestedBtn') }[relation]
      || (person.private ? t('requestFollow') : t('follow'));
    // They asked to follow you: answer here too, not only in notifications.
    const asked = getRequests().some((r) => r.id === uid);
    action.innerHTML = `${asked ? `
      <div class="card request-card">
        <p>${t('wantsToFollow', `<bdi>${escapeHtml(person.name)}</bdi>`)}</p>
        <div class="note-actions">
          <button type="button" class="small-btn is-primary accept-btn">${t('accept')}</button>
          <button type="button" class="small-btn decline-btn">${t('decline')}</button>
        </div>
      </div>` : ''}
      <button type="button" class="${relation === 'none' ? 'btn-primary' : 'btn-secondary'} follow-btn"
      aria-pressed="${relation !== 'none'}">${label}</button><p class="meta follow-error" role="alert" hidden></p>`;
    action.querySelector('.follow-btn').addEventListener('click', onFollowTap);
    action.querySelectorAll('.accept-btn, .decline-btn').forEach((btn) => btn.addEventListener('click', async () => {
      const card = btn.closest('.request-card');
      card.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      const yes = btn.classList.contains('accept-btn');
      try {
        await (yes ? accept : decline)(me, uid);
        card.innerHTML = `<p>${t(yes ? 'requestAccepted' : 'requestDeclined')}</p>`;
      } catch (err) {
        console.error('Answering the request failed:', err);
        card.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      }
    }));
  }

  async function drawGoals() {
    try {
      const goals = await getPageGoals(uid);
      if (!screen.isConnected) return;
      body.innerHTML = goalsHtml(goals, uid === me);
      body.querySelectorAll('.steal-btn').forEach((btn) => btn.addEventListener('click', () => {
        startSteal({ owner: uid, ownerName: person.name, goalId: btn.dataset.goal, goal: goals.find((g) => g.id === btn.dataset.goal) });
        location.hash = '#/goal/steal';
      }));
    } catch (err) {
      if (!screen.isConnected) return;
      if (err.code !== 'permission-denied') { console.error(err); fail('personFailed'); return; }
      body.innerHTML = `
        <div class="card locked">
          ${lockIcon}
          <h2>${t('lockedTitle')}</h2>
          <p class="meta">${t(relation === 'requested' ? 'lockedWaiting' : 'lockedText')}</p>
        </div>`;
    }
    body.removeAttribute('aria-busy');
  }

  async function onFollowTap(e) {
    const btn = e.currentTarget;
    const error = action.querySelector('.follow-error');
    if (relation !== 'none') {
      const requested = relation === 'requested';
      const ok = await confirmDialog(requested
        ? { title: t('cancelRequestTitle'), message: t('cancelRequestText'), confirmLabel: t('cancelRequest'), cancelLabel: t('keep') }
        : { title: t('unfollowTitle', person.name), message: t(person.private ? 'unfollowPrivate' : 'unfollowPublic'), confirmLabel: t('unfollow'), danger: true });
      if (!ok) return;
    }
    btn.disabled = true;
    try {
      try {
        relation = relation === 'none' ? await follow(me, uid, !!person.private) : (await unfollow(me, uid), 'none');
      } catch (err) {
        // They may have gone private since this page opened: check, and ask instead.
        if (relation !== 'none' || err.code !== 'permission-denied') throw err;
        person = await getPerson(uid);
        if (!person?.private) throw err;
        relation = await follow(me, uid, true);
      }
    } catch (err) {
      console.error('Follow failed:', err);
      btn.disabled = false;
      error.textContent = t('followFailed');
      error.hidden = false;
      return;
    }
    if (!screen.isConnected) return;
    drawAction();
    action.querySelector('.follow-btn').focus();
    drawGoals(); // following a private account doesn't unlock it until they accept
  }

  (async () => {
    try {
      person = await getPerson(uid);
      if (!screen.isConnected) return;
      if (!person) { head.hidden = true; fail('personMissing'); return; }
      drawHead();
      relation = uid === me ? 'self' : await relationTo(me, uid);
      if (!screen.isConnected) return;
      drawAction();
      await drawGoals();
    } catch (err) {
      console.error('Loading the page failed:', err);
      if (screen.isConnected) fail('personFailed');
    }
  })();
}
