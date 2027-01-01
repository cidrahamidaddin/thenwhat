/*
  "Your public page" (#/profile): pick a username and a photo.

  While you type, the username is checked: first here on the phone (length,
  allowed characters, rude words; see username.js), then, after a short
  pause, with the server: is someone else using it?

  The photo is shrunk on the phone before saving (people.js). Without one,
  your first letter on a colored circle is used (avatar.js).

  Below the form (not on the setup screen): a "Private account" switch and
  the list of goals with a tick for each one shown on your page. These save
  as soon as you tap them.

  With { setup: true } it's the first screen after signing up ("Choose
  your username"): no back button, and the name box starts with the name
  on your Google account, tidied to fit the rules. You can change it.
*/
import { auth } from '../lib/firebase.js';
import { getUid, getMe, getGoals, setGoalHidden, googlePhoto, googlePhotoOffered } from '../lib/store.js';
import { cropBanner } from '../components/bannerCrop.js';
import { savePerson, isTaken, shrinkPhoto, setPrivate, setBanner, setBannerPhoto, bannerPhoto, knownBannerPhoto } from '../lib/people.js';
import { PRESETS, presetSvg, bannerInner, bannerUnlocked, lockedBanner } from '../components/banner.js';
import { problemWith, tidy, keyOf, MIN, MAX } from '../lib/username.js';
import { avatar } from '../components/avatar.js';
import { appHeader, pageHeading } from '../components/header.js';
import { escapeHtml } from '../lib/html.js';
import { t, num } from '../lib/i18n.js';

// A starting suggestion from your Google name: only allowed characters,
// at most 20 of them. Empty if what's left isn't a good name.
function suggestedName() {
  const google = tidy((auth.currentUser?.displayName || '').replace(/[^\p{L}\p{M}\p{N}_. -]/gu, ''));
  const cut = tidy([...google].slice(0, MAX).join(''));
  return problemWith(cut) ? '' : cut;
}

const pen = `<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>`;

export function renderProfile({ setup = false } = {}) {
  const me = getMe();
  const title = setup ? t('setupTitle') : t('publicPage');
  const name = me?.name || (setup ? suggestedName() : '');
  return `
  ${appHeader(setup ? { minimal: true } : { title, back: '#/menu', action: me?.name
    ? `<button type="button" class="icon-btn topbar-action share-page" aria-label="${t('sharePage')}" title="${t('sharePage')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg></button>` : '' })}
  <div class="screen profile-screen ${setup ? 'is-setup' : ''}">
    ${setup ? `<h1 class="setup-title">${title}</h1><p class="setup-intro">${t('setupIntro')}</p>` : pageHeading(title)}
    <form class="card profile-form ${setup ? '' : 'has-banner'}" novalidate>
      ${setup ? '' : `<div class="form-banner">${formBannerInner(me)}
        <button type="button" class="banner-edit" aria-haspopup="dialog" aria-label="${t('editBanner')}">${pen}</button>
      </div>`}
      <!-- The picture is the button: tap it to add a photo, or (if there is
           one) to choose between changing and removing it. -->
      <div class="photo-row">
        <button type="button" class="photo-edit" aria-haspopup="true" aria-expanded="false"
                aria-label="${me?.photo ? t('editPhoto') : t('choosePhoto')}">
          <span class="photo-preview">${avatar(me, 'big')}</span>
          <span class="photo-pen" aria-hidden="true">${pen}</span>
        </button>
        <div class="photo-menu card" role="menu" hidden>
          <button type="button" role="menuitem" class="photo-change">${t('changePhoto')}</button>
          <button type="button" role="menuitem" class="photo-remove">${t('removePhoto')}</button>
        </div>
        <input type="file" accept="image/*" class="visually-hidden" tabindex="-1" aria-hidden="true">
      </div>
      <p class="meta photo-error" role="alert" hidden>${t('photoFailed')}</p>

      <label class="field">
        <span class="label">${t('username')}</span>
        <input name="username" type="text" maxlength="40" dir="auto" autocomplete="off"
               autocapitalize="off" spellcheck="false" value="${escapeHtml(name)}"
               aria-describedby="name-status name-rules">
      </label>
      <p class="meta" id="name-rules">${t('nameRules', num(MIN), num(MAX))}</p>
      <p class="meta name-status" id="name-status" aria-live="polite"></p>

      <button type="submit" class="btn-primary">${setup ? t('setupGo') : t('saveChanges')}</button>
    </form>
    ${setup ? '' : pageSettings(me)}
    <p class="meta public-note">${t('publicNote')}</p>
  </div>`;
}

// Private switch and which goals show. Needs a username first.
function pageSettings(me) {
  if (!me) return '';
  const goals = getGoals();
  const rows = goals.map((g) => `
    <label class="import-row">
      <input type="checkbox" data-goal="${escapeHtml(g.id)}" ${g.hidden ? '' : 'checked'}>
      <bdi>${escapeHtml(g.title)}</bdi>
    </label>`).join('');
  return `
    <section class="card page-settings">
      <label class="switch-row">
        <span class="switch-text">
          <span class="switch-title">${t('privateAccount')}</span>
          <span class="meta">${t('privateHelp')}</span>
        </span>
        <input type="checkbox" role="switch" class="private-switch" ${me.private ? 'checked' : ''}>
      </label>
      <p class="meta setting-error" role="alert" hidden>${t('settingFailed')}</p>
    </section>

    <h2 class="section-title page-goals-title">${t('goalsOnPage')}</h2>
    <p class="meta">${goals.length ? t('goalsOnPageHelp') : t('noGoalsYet')}</p>
    ${goals.length ? `<div class="card import-list shown-goals">${rows}</div>` : ''}
    <a class="import-link see-page" href="#/u/${encodeURIComponent(getUid())}">${t('seeMyPage')}</a>
    <p class="toast share-page-done" role="status" hidden>${t('linkCopied')}</p>`;
}

// A link to your page, with your username: thenwhat.web.app/follow/lina.
// A real address (not #/@lina) so WhatsApp and Messages show the invite
// card from public/follow.html; that page then opens #/@lina in the app.
// Changing your username changes it.
export const pageLink = (name) => `${location.origin}/follow/${encodeURIComponent(name)}`;

// "Share my page": the phone's share sheet, or else copy the link.
async function sharePage(root) {
  const me = getMe();
  if (!me?.name) return;
  const url = pageLink(me.name);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: t('sharePageTitle', me.name), text: t('sharePageText'), url }); return; }
    catch (err) { if (err.name === 'AbortError') return; } // closed the sheet
  }
  try {
    await navigator.clipboard.writeText(url);
    const done = root.querySelector('.share-page-done');
    done.hidden = false;
    setTimeout(() => { done.hidden = true; }, 2500);
  } catch { window.prompt(t('copyThisLink'), url); }
}

// The "your photo" choice: a picture icon, or your photo once you have one.
const photoIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4"/></svg><svg class="banner-plus" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v10M7 12h10"/></svg>`;
function showUploadThumb(card, photo) {
  const face = card.querySelector('.banner-upload-face');
  if (face && photo) face.innerHTML = `<img src="${photo}" alt="">`;
}

// The strip at the top of the card: your banner, or (locked) what you need.
function formBannerInner(me) {
  if (!bannerUnlocked(me)) return `<div class="form-banner-locked">${lockedBanner(me?.goalCount)}</div>`;
  return `<div class="form-banner-pic">${bannerInner(me.banner, me.banner === 'custom' ? knownBannerPhoto(getUid()) : null)}</div>`;
}

// The banner pop-up (the pencil on the banner): locked until 5 goals, then
// a row of designs, your own photo, or none. Tapping one saves it.
function bannerChoices(me) {
  if (!bannerUnlocked(me)) {
    return `<h2 id="banner-title">${t('bannerTitle')}</h2>
      <section class="banner-card">${lockedBanner(me.goalCount)}</section>`;
  }
  const opt = (id, inner, label) => `
    <button type="button" class="banner-opt" data-banner="${id}" aria-pressed="${(me.banner || '') === id}" aria-label="${label}">${inner}</button>`;
  return `<h2 id="banner-title">${t('bannerTitle')}</h2>
    <section class="banner-card">
      <p class="meta">${t('bannerHelp')}</p>
      <div class="banner-preview">${bannerInner(me.banner, me.banner === 'custom' ? knownBannerPhoto(getUid()) : null)}</div>
      <div class="banner-opts">
        ${opt('', `<span>${t('bannerNone')}</span>`, t('bannerNone'))}
        ${Object.keys(PRESETS).map((id) => opt(id, presetSvg(id), PRESETS[id].name)).join('')}
        <label class="banner-opt banner-upload ${me.banner === 'custom' ? 'is-on' : ''}" aria-label="${t('bannerUpload')}" title="${t('bannerUpload')}">
          <input type="file" accept="image/*" class="visually-hidden banner-file">
          <span class="banner-upload-face">${photoIcon}</span>
        </label>
      </div>
      <p class="meta banner-error" role="alert" hidden></p>
    </section>`;
}

// Opened from the pencil on the banner, or straight away when you came
// from the "New: banners" pop-up (main.js sets OPEN_BANNER).
export const OPEN_BANNER = 'thenwhat.openBanner';
function mountBanner(root) {
  const btn = root.querySelector('.banner-edit');
  if (!btn) return;
  btn.onclick = () => openBannerDialog(root);
  if (sessionStorage.getItem(OPEN_BANNER)) { sessionStorage.removeItem(OPEN_BANNER); openBannerDialog(root); }
}

// Draw your banner again at the top of the card (after choosing).
function refreshFormBanner(root, inner) {
  const pic = root.querySelector('.form-banner-pic');
  if (pic) pic.innerHTML = inner;
}

function openBannerDialog(root) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal banner-modal';
  dialog.setAttribute('aria-labelledby', 'banner-title');
  // Inside a wrapper with the padding, so a tap on the edge still counts as inside.
  dialog.innerHTML = `<div class="banner-modal-body">${bannerChoices(getMe())}
    <div class="modal-actions one"><button type="button" class="modal-btn is-primary banner-done">${t('bannerDone')}</button></div></div>`;
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.querySelector('.banner-done').addEventListener('click', () => dialog.close());
  document.body.append(dialog);
  dialog.showModal();
  wireChoices(dialog, root);
}

function wireChoices(dialog, root) {
  const card = dialog.querySelector('.banner-card');
  if (!card.querySelector('.banner-opts')) return;
  const preview = card.querySelector('.banner-preview');
  const error = card.querySelector('.banner-error');
  const mark = (id) => {
    card.querySelectorAll('[data-banner]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.banner === id)));
    card.querySelector('.banner-upload').classList.toggle('is-on', id === 'custom');
  };
  const fail = (key) => { error.textContent = t(key); error.hidden = false; };
  if (getMe()?.banner === 'custom') bannerPhoto(getUid(), (p) => { preview.innerHTML = bannerInner('custom', p); showUploadThumb(card, p); }).catch(() => {});
  card.querySelectorAll('[data-banner]').forEach((btn) => btn.addEventListener('click', async () => {
    const id = btn.dataset.banner;
    const before = preview.innerHTML;
    error.hidden = true;
    preview.innerHTML = bannerInner(id); mark(id); refreshFormBanner(root, bannerInner(id));
    try { await setBanner(getUid(), id || null); }
    catch (err) { console.error('Saving banner failed:', err); preview.innerHTML = before; refreshFormBanner(root, before); mark(getMe()?.banner || ''); fail('bannerFailed'); }
  }));
  card.querySelector('.banner-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    error.hidden = true;
    let photo;
    try { photo = await cropBanner(file); } catch { fail('bannerPhotoError'); return; }
    if (!photo) return; // cancelled
    preview.innerHTML = bannerInner('custom', photo); mark('custom'); refreshFormBanner(root, bannerInner('custom', photo)); showUploadThumb(card, photo);
    try { await setBannerPhoto(getUid(), photo); }
    catch (err) { console.error('Saving banner photo failed:', err); fail('bannerFailed'); }
  });
}

export function mountProfile(root, { leaveTo }) {
  mountBanner(root);
  if (getMe()?.banner === 'custom' && bannerUnlocked(getMe())) {
    bannerPhoto(getUid(), (p) => refreshFormBanner(root, bannerInner('custom', p))).catch(() => {});
  }
  // onclick, not addEventListener: the top bar is reused between screens.
  const shareBtn = root.querySelector('.share-page');
  if (shareBtn) shareBtn.onclick = () => sharePage(root);
  const form = root.querySelector('.profile-form');
  const input = form.username;
  const status = form.querySelector('.name-status');
  const preview = form.querySelector('.photo-preview');
  const editBtn = form.querySelector('.photo-edit');
  const menu = form.querySelector('.photo-menu');
  const fileInput = form.querySelector('input[type=file]');
  const photoError = form.querySelector('.photo-error');
  const saveBtn = form.querySelector('.btn-primary');
  const me = getMe();
  let photo = me?.photo || null;
  const setup = !!root.querySelector('.is-setup');

  // The preview follows what's typed (the first letter) and the photo.
  const showPreview = () => {
    const name = tidy(input.value);
    preview.innerHTML = avatar(name || photo ? { name, nameKey: keyOf(name), photo } : null, 'big');
    editBtn.setAttribute('aria-label', photo ? t('editPhoto') : t('choosePhoto'));
  };

  // Tapping the picture: no photo yet → pick one straight away.
  // A photo already → a small menu: Change photo / Remove photo.
  const closeMenu = () => { menu.hidden = true; editBtn.setAttribute('aria-expanded', 'false'); };
  editBtn.addEventListener('click', () => {
    if (!photo) { fileInput.click(); return; }
    menu.hidden = !menu.hidden;
    editBtn.setAttribute('aria-expanded', String(!menu.hidden));
    if (!menu.hidden) menu.querySelector('button').focus();
  });
  menu.querySelector('.photo-change').addEventListener('click', () => { closeMenu(); fileInput.click(); });
  menu.querySelector('.photo-remove').addEventListener('click', () => { closeMenu(); photo = null; photoPicked = true; showPreview(); editBtn.focus(); });
  // A tap anywhere else, or Esc, closes the menu.
  root.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.photo-menu, .photo-edit')) closeMenu(); });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); editBtn.focus(); } });

  const say = (key, kind = '') => {
    status.textContent = key ? t(key, num(MIN), num(MAX)) : '';
    status.dataset.kind = kind; // 'bad' shows it in red, 'good' in teal
  };

  // Check the name: on the phone straight away, with the server after a pause.
  let timer = null;
  let asked = 0; // only the latest question to the server counts
  function check() {
    clearTimeout(timer);
    const name = input.value;
    if (!tidy(name)) return say('');
    const problem = problemWith(name);
    if (problem) return say(problem, 'bad');
    if (keyOf(name) === me?.nameKey) return say('');
    say('nameChecking');
    const n = ++asked;
    timer = setTimeout(async () => {
      try {
        const taken = await isTaken(name, getUid());
        if (n === asked) say(taken ? 'nameTaken' : 'nameFree', taken ? 'bad' : 'good');
      } catch { if (n === asked) say(''); } // offline: Save will say so
    }, 450);
  }
  // Signing up: start with your Google picture, if you have one.
  let photoPicked = false;
  if (setup && !photo) {
    googlePhoto().then((p) => { if (!photoPicked && !photo) { photo = p; showPreview(); } })
      .catch((err) => console.warn('Google photo not used:', err.message));
  }
  input.addEventListener('input', () => { check(); showPreview(); });
  if (input.value && keyOf(input.value) !== me?.nameKey) { check(); showPreview(); } // the suggested name

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so picking the same photo again still works
    if (!file) return;
    photoPicked = true;
    photoError.hidden = true;
    try {
      photo = await shrinkPhoto(file);
    } catch {
      photoError.hidden = false; // a file the browser can't open
    }
    showPreview();
  });

  // Page settings save straight away.
  const privateSwitch = root.querySelector('.private-switch');
  privateSwitch?.addEventListener('change', async () => {
    const error = root.querySelector('.setting-error');
    error.hidden = true;
    try {
      await setPrivate(getUid(), privateSwitch.checked);
    } catch (err) {
      console.error('Saving private failed:', err);
      privateSwitch.checked = !privateSwitch.checked;
      error.hidden = false;
    }
  });
  root.querySelectorAll('[data-goal]').forEach((box) => box.addEventListener('change', () => {
    setGoalHidden(box.dataset.goal, !box.checked);
  }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const problem = problemWith(input.value);
    if (problem) { say(problem, 'bad'); input.focus(); return; }
    if (!navigator.onLine) { say('needOnline', 'bad'); return; }
    saveBtn.disabled = true;
    try {
      await savePerson(getUid(), getMe(), { name: input.value, photo });
      if (setup) googlePhotoOffered();
      leaveTo('#/menu');
    } catch (err) {
      say(err.code === 'taken' ? 'nameTaken' : 'profileSaveFailed', 'bad');
      if (err.code !== 'taken') console.error('Saving the profile failed:', err);
      saveBtn.disabled = false;
    }
  });
}
