/*
  A shared link (#/@lina or #/u/<id>) opened by someone who isn't signed in:
  who it is (photo and username) and a Follow button. Following needs an
  account, so Follow leads to sign-in; after you've made your profile you
  land on their page and the follow goes through by itself (person.js).
*/
import { uidOf, personOnce } from '../lib/people.js';
import { avatar } from '../components/avatar.js';
import { escapeHtml } from '../lib/html.js';
import { t } from '../lib/i18n.js';
import { logo } from '../components/header.js';

export const PREVIEW_DONE = 'thenwhat.previewDone'; // went on to sign in
export const FOLLOW_AFTER = 'thenwhat.followAfter'; // { uid, name }: follow once signed in

export function renderLinkPreview() {
  return `<div class="screen link-preview"><p class="meta">${t('loading')}</p></div>`;
}

export async function mountLinkPreview(root, redraw) {
  const [, first, second] = location.hash.split('/');
  const hash = location.hash;
  let uid = null;
  try {
    uid = first?.startsWith('@') ? await uidOf(decodeURIComponent(first.slice(1))) : decodeURIComponent(second || '');
  } catch { uid = null; }
  const person = uid ? await personOnce(uid).catch(() => null) : null;
  if (location.hash !== hash) return; // went somewhere else meanwhile
  const box = root.querySelector('.link-preview');
  const toSignIn = () => { sessionStorage.setItem(PREVIEW_DONE, '1'); redraw(); };
  if (!person) {
    box.innerHTML = `
      <p class="meta">${t('noSuchUser', first?.startsWith('@') ? `<bdi>${escapeHtml(decodeURIComponent(first.slice(1)))}</bdi>` : '')}</p>
      <button type="button" class="btn-primary preview-signin">${t('previewGoApp')}</button>`;
  } else {
    const name = `<bdi>${escapeHtml(person.name)}</bdi>`;
    box.innerHTML = `
      <p class="preview-brand">${logo}<span>${t('appName')}</span></p>
      ${avatar(person, 'big')}
      <h1 class="person-title">${name}</h1>
      <p class="preview-text">${t('previewOnApp', name)}</p>
      <button type="button" class="btn-primary preview-follow">${person.private ? t('requestFollow') : t('follow')}</button>
      <p class="meta preview-need" hidden>${t('previewNeedProfile', name)}</p>
      <button type="button" class="text-btn preview-signin">${t('previewHaveAccount')}</button>`;
    box.querySelector('.preview-follow').addEventListener('click', () => {
      sessionStorage.setItem(FOLLOW_AFTER, JSON.stringify({ uid, name: person.name }));
      toSignIn();
    });
  }
  box.querySelector('.preview-signin').addEventListener('click', toSignIn);
}
