/*
  Someone's page (#/u/<their id>): their picture, username, a Follow
  button, and the goals they chose to show.

  The page is drawn straight away with what we know, then mount() asks
  the server for the rest (their profile, whether you follow them, their
  goals) and fills it in.

  Private account and you don't follow it: the server refuses to send the
  goals (firestore.rules), and the page shows a lock instead.
  Your own page: a note that this is what others see, and a link to edit it.

  Someone else's page has a ⋯ button: report them, or block them.
  You blocked them: a note and an Unblock button, no goals.
  They blocked you: "You can't see this account", no Follow button.
*/
import { getUid, getStealCount, getRequests, isBlocked, isStolenFromMe } from '../lib/store.js';
import {
  getPerson, knownPerson, relationTo, follow, unfollow, getPageGoals, startSteal, accept, decline,
  block, unblock, report,
} from '../lib/social.js';
import { goalCard } from './home.js';
import { lockIcon } from './search.js';
import { avatar } from '../components/avatar.js';
import { confirmDialog, menuDialog } from '../components/dialog.js';
import { appHeader, pageHeading } from '../components/header.js';
import { escapeHtml } from '../lib/html.js';
import { isComplete } from '../lib/goals.js';
import { t, num } from '../lib/i18n.js';
import { bannerUnlocked, bannerInner, lockedBanner } from '../components/banner.js';
import { bannerPhoto, knownBannerPhoto } from '../lib/people.js';

// "<b>5</b> goals", the number standing out like a profile stat.
const goalCountText = (n) => t('goalCount', `<b>${num(n)}</b>`, n);

export function renderPerson(uid) {
  const person = knownPerson(uid);
  const name = person?.name ? escapeHtml(person.name) : '';
  return `
  ${appHeader({ title: name ? `<bdi>${name}</bdi>` : '', back: '#/search' })}
  <div class="screen person-screen" data-uid="${escapeHtml(uid)}">
    ${pageHeading(name ? `<bdi>${name}</bdi>` : t('loading'))}
    <section class="person-head">
      <div class="person-banner" hidden></div>
      <button type="button" class="icon-btn more-btn" aria-label="${t('moreActions')}" hidden>${moreIcon}</button>
      ${avatar(person, 'big')}
      <h2 class="person-title"><bdi>${name}</bdi></h2>
      <p class="person-count" ${Number.isInteger(person?.goalCount) ? '' : 'hidden'}>${Number.isInteger(person?.goalCount) ? goalCountText(person.goalCount) : ''}</p>
      <div class="person-action"></div>
    </section>
    <div class="person-body" aria-busy="true"></div>
  </div>`;
}

const moreIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>`;

const REASONS = ['spam', 'harassment', 'inappropriate', 'hate', 'other'];
const reasonLabel = (r) => t('reason' + r[0].toUpperCase() + r.slice(1));

// The report form: pick a reason, say what happened (5 to 500 characters).
// Resolves once it's sent (true) or cancelled (false).
function reportDialog(me, uid, name) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal report-modal';
    dialog.setAttribute('aria-labelledby', 'modal-title');
    dialog.innerHTML = `
      <form>
        <h2 id="modal-title">${t('reportTitle', `<bdi>${escapeHtml(name)}</bdi>`)}</h2>
        <fieldset class="report-reasons">
          <legend>${t('reportReason')}</legend>
          ${REASONS.map((r, i) => `<label><input type="radio" name="reason" value="${r}" ${i ? '' : 'required'}><span>${reasonLabel(r)}</span></label>`).join('')}
        </fieldset>
        <label class="report-details">
          <span>${t('reportDetails')}</span>
          <textarea name="details" rows="3" minlength="5" maxlength="500" required></textarea>
          <span class="meta">${t('reportDetailsHint')}</span>
        </label>
        <p class="meta report-error" role="alert" hidden></p>
        <div class="modal-actions">
          <button type="button" value="cancel" class="modal-btn cancel-btn">${t('cancel')}</button>
          <button type="submit" class="modal-btn is-primary">${t('reportSend')}</button>
        </div>
      </form>`;
    const form = dialog.querySelector('form');
    let sent = false;
    dialog.addEventListener('close', () => { resolve(sent); dialog.remove(); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.querySelector('.cancel-btn').addEventListener('click', () => dialog.close());
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const details = form.details.value.trim();
      if (details.length < 5) { form.details.setCustomValidity(t('reportDetailsHint')); form.reportValidity(); return; }
      const send = form.querySelector('[type=submit]');
      send.disabled = true;
      try {
        await report(me, uid, form.reason.value, details);
        sent = true;
        dialog.close();
      } catch (err) {
        console.error('Report failed:', err);
        send.disabled = false;
        const error = dialog.querySelector('.report-error');
        error.textContent = t('reportFailed');
        error.hidden = false;
      }
    });
    form.details.addEventListener('input', () => form.details.setCustomValidity(''));
    document.body.append(dialog);
    dialog.showModal();
  });
}

const stealIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;

// Someone else's goals get a "Steal this goal" button. On your own page,
// each goal says how many people stole it (only you see that).
const goalsHtml = (goals, mine, owner) => {
  if (!goals.length) return `<p class="meta person-empty">${t('noPublicGoals')}</p>`;
  // Unfinished goals first, like on your own home screen.
  const sorted = [...goals.filter((g) => !isComplete(g)), ...goals.filter(isComplete)];
  const extra = (g) => {
    // A goal they stole from you: you can't steal it back.
    if (!mine && isStolenFromMe(owner, g.id)) return `<p class="meta stolen-count stolen-from-you">${t('stolenFromYou')}</p>`;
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
  // Their banner photo, fetched alongside their profile rather than after it.
  if (knownPerson(uid)?.banner === 'custom') bannerPhoto(uid).catch(() => {});

  const fail = (key) => {
    body.innerHTML = `<p class="meta person-empty">${t(key)}</p>`;
    body.removeAttribute('aria-busy');
  };

  function drawHead() {
    head.querySelector('.avatar').outerHTML = avatar(person, 'big');
    head.querySelector('.person-title').innerHTML = `<bdi>${escapeHtml(person.name)}</bdi>`;
    drawBanner();
    // "5 goals": every goal they have, even ones they don't show.
    const count = head.querySelector('.person-count');
    count.hidden = !Number.isInteger(person.goalCount);
    if (!count.hidden) count.innerHTML = goalCountText(person.goalCount);
    // The phone's top bar shows the name too.
    const barTitle = root.querySelector('.topbar-title');
    if (barTitle) { barTitle.innerHTML = `<bdi>${escapeHtml(person.name)}</bdi>`; barTitle.hidden = false; }
    root.querySelector('.page-heading').innerHTML = `<bdi>${escapeHtml(person.name)}</bdi>`;
  }

  // Their banner (banner.js), once they've unlocked it. On your own page
  // before that: what you need to unlock it.
  let bannerKey = '';
  function drawBanner() {
    const box = head.querySelector('.person-banner');
    const on = bannerUnlocked(person) && person.banner;
    const key = on ? person.banner : uid === me ? `locked${person.goalCount || 0}` : '';
    if (key === bannerKey) return;
    bannerKey = key;
    head.classList.toggle('has-banner', !!key);
    box.hidden = !key;
    box.classList.toggle('is-locked', !on && !!key);
    if (!key) { box.innerHTML = ''; return; }
    if (!on) { box.innerHTML = `<a href="#/profile" class="banner-locked-link">${lockedBanner(person.goalCount)}</a>`; return; }
    box.innerHTML = bannerInner(person.banner, person.banner === 'custom' ? knownBannerPhoto(uid) : null);
    if (person.banner === 'custom') {
      bannerPhoto(uid, (photo) => { if (bannerKey === 'custom') box.innerHTML = bannerInner('custom', photo); }).catch(() => {});
    }
  }

  function drawAction() {
    if (uid === me) {
      action.innerHTML = `<p class="meta">${t('yourPageNote')}</p><a class="btn-secondary" href="#/profile">${t('editPage')}</a>`;
      return;
    }
    const nameHtml = `<bdi>${escapeHtml(person.name)}</bdi>`;
    if (isBlocked(uid)) {
      action.innerHTML = `<p class="meta">${t('blockedNote', nameHtml)}</p>
        <button type="button" class="btn-secondary unblock-btn">${t('unblock')}</button>`;
      action.querySelector('.unblock-btn').addEventListener('click', onUnblock);
      return;
    }
    if (relation === 'blockedYou') { action.innerHTML = ''; return; }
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
    const followBtn = action.querySelector('.follow-btn');
    followBtn.addEventListener('click', onFollowTap);
    // You tapped Follow on their shared link before you had an account.
    let wanted = null;
    try { wanted = JSON.parse(sessionStorage.getItem('thenwhat.followAfter')); } catch { /* none */ }
    if (wanted?.uid === uid) {
      sessionStorage.removeItem('thenwhat.followAfter');
      if (relation === 'none') followBtn.click();
    }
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
    if (isBlocked(uid)) { body.innerHTML = ''; body.removeAttribute('aria-busy'); return; }
    if (relation === 'blockedYou') {
      body.innerHTML = `<div class="card locked">${lockIcon}<h2>${t('blockedByTitle')}</h2><p class="meta">${t('blockedByText')}</p></div>`;
      body.removeAttribute('aria-busy');
      return;
    }
    try {
      const goals = await getPageGoals(uid);
      if (!screen.isConnected) return;
      body.innerHTML = goalsHtml(goals, uid === me, uid);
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

  async function onMore() {
    const name = `<bdi>${escapeHtml(person.name)}</bdi>`;
    const blocked = isBlocked(uid);
    const choice = await menuDialog({ title: name, items: [
      { value: 'report', label: t('reportUser', name) },
      blocked ? { value: 'unblock', label: t('unblockUser', name) } : { value: 'block', label: t('blockUser', name), danger: true },
    ] });
    if (choice === 'report') {
      if (!await reportDialog(me, uid, person.name)) return;
      if (blocked) {
        await confirmDialog({ title: t('reportSent'), message: '', cancelLabel: null });
        return;
      }
      // Thanks, and: block them too?
      const also = await confirmDialog({ title: t('reportSent'), message: t('alsoBlock', person.name),
        confirmLabel: t('block'), cancelLabel: t('notNow'), danger: true });
      if (also) await doBlock();
    } else if (choice === 'block') {
      const ok = await confirmDialog({ title: t('blockTitle', person.name), message: t('blockText'), confirmLabel: t('block'), danger: true });
      if (ok) await doBlock();
    } else if (choice === 'unblock') {
      onUnblock();
    }
  }

  async function doBlock() {
    try {
      await block(me, uid);
    } catch (err) {
      console.error('Block failed:', err);
      await confirmDialog({ title: t('blockTitle', person.name), message: t('followFailed'), cancelLabel: null });
      return;
    }
    relation = 'none';
    redraw();
  }

  async function onUnblock() {
    try {
      await unblock(me, uid);
    } catch (err) {
      console.error('Unblock failed:', err);
      return;
    }
    redraw();
  }

  // Firestore updates the blocked list in store.js as soon as the write is
  // made, so by now isBlocked() already has the answer.
  async function redraw() {
    if (!screen.isConnected) return;
    if (!isBlocked(uid)) relation = await relationTo(me, uid);
    drawAction();
    body.setAttribute('aria-busy', 'true');
    await drawGoals();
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
      if (uid !== me) {
        const more = head.querySelector('.more-btn');
        more.hidden = false;
        more.addEventListener('click', onMore);
      }
      drawAction();
      await drawGoals();
    } catch (err) {
      console.error('Loading the page failed:', err);
      if (screen.isConnected) fail('personFailed');
    }
  })();
}
