/*
  "Your public page" (#/profile): pick a username and a photo.

  While you type, the username is checked: first here on the phone (length,
  allowed characters, rude words; see username.js), then, after a short
  pause, with the server: is someone else using it?

  The photo is shrunk on the phone before saving (people.js). Without one,
  your first letter on a colored circle is used (avatar.js).
*/
import { getUid, getMe } from '../lib/store.js';
import { savePerson, isTaken, shrinkPhoto } from '../lib/people.js';
import { problemWith, tidy, keyOf, MIN, MAX } from '../lib/username.js';
import { avatar } from '../components/avatar.js';
import { appHeader, pageHeading } from '../components/header.js';
import { escapeHtml } from '../lib/html.js';
import { t, num } from '../lib/i18n.js';

export function renderProfile() {
  const me = getMe();
  return `
  ${appHeader({ title: t('publicPage'), back: '#/menu' })}
  <div class="screen profile-screen">
    ${pageHeading(t('publicPage'))}
    <form class="card profile-form" novalidate>
      <div class="photo-row">
        <div class="photo-preview">${avatar(me, 'big')}</div>
        <div class="photo-buttons">
          <label class="btn-secondary photo-pick">
            <span>${me?.photo ? t('changePhoto') : t('choosePhoto')}</span>
            <input type="file" accept="image/*" class="visually-hidden">
          </label>
          <button type="button" class="text-btn photo-remove" ${me?.photo ? '' : 'hidden'}>${t('removePhoto')}</button>
        </div>
      </div>
      <p class="meta photo-error" role="alert" hidden>${t('photoFailed')}</p>

      <label class="field">
        <span class="label">${t('username')}</span>
        <input name="username" type="text" maxlength="40" dir="auto" autocomplete="off"
               autocapitalize="off" spellcheck="false" value="${escapeHtml(me?.name || '')}"
               aria-describedby="name-status name-rules">
      </label>
      <p class="meta name-status" id="name-status" aria-live="polite"></p>
      <p class="meta" id="name-rules">${t('nameRules', num(MIN), num(MAX))}</p>

      <button type="submit" class="btn-primary">${t('saveChanges')}</button>
    </form>
    <p class="meta public-note">${t('publicNote')}</p>
  </div>`;
}

export function mountProfile(root, { leaveTo }) {
  const form = root.querySelector('.profile-form');
  const input = form.username;
  const status = form.querySelector('.name-status');
  const preview = form.querySelector('.photo-preview');
  const pickLabel = form.querySelector('.photo-pick span');
  const removeBtn = form.querySelector('.photo-remove');
  const photoError = form.querySelector('.photo-error');
  const saveBtn = form.querySelector('.btn-primary');
  const me = getMe();
  let photo = me?.photo || null;

  // The preview follows what's typed (the first letter) and the photo.
  const showPreview = () => {
    const name = tidy(input.value);
    preview.innerHTML = avatar(name || photo ? { name, nameKey: keyOf(name), photo } : null, 'big');
    pickLabel.textContent = photo ? t('changePhoto') : t('choosePhoto');
    removeBtn.hidden = !photo;
  };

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
  input.addEventListener('input', () => { check(); showPreview(); });

  form.querySelector('input[type=file]').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so picking the same photo again still works
    if (!file) return;
    photoError.hidden = true;
    try {
      photo = await shrinkPhoto(file);
    } catch {
      photoError.hidden = false; // a file the browser can't open
    }
    showPreview();
  });
  removeBtn.addEventListener('click', () => { photo = null; showPreview(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const problem = problemWith(input.value);
    if (problem) { say(problem, 'bad'); input.focus(); return; }
    if (!navigator.onLine) { say('needOnline', 'bad'); return; }
    saveBtn.disabled = true;
    try {
      await savePerson(getUid(), getMe(), { name: input.value, photo });
      leaveTo('#/menu');
    } catch (err) {
      say(err.code === 'taken' ? 'nameTaken' : 'profileSaveFailed', 'bad');
      if (err.code !== 'taken') console.error('Saving the profile failed:', err);
      saveBtn.disabled = false;
    }
  });
}
