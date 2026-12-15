/*
  Share my 2027 goals (#/share).

  A preview of the image, and your goals with checkboxes (all ticked at
  first). Unticking a goal redraws the preview without it.

  "Share image" uses the Web Share API: navigator.share() opens the phone's
  own share sheet (X, Messages, Instagram...) with the picture attached.
  Not every browser can share files, so "Save image" is always there too.
*/
import { appHeader, pageHeading } from '../components/header.js';
import { drawShareImage, loadFonts, SITE } from '../components/shareImage.js';
import { getGoals } from '../lib/store.js';
import { categoryColor } from '../lib/goals.js';
import { escapeHtml } from '../lib/html.js';
import { t, num, categoryLabel } from '../lib/i18n.js';
import { YEAR } from '../lib/dates.js';

const FILE_NAME = `then-what-${YEAR}-goals.png`;

export function renderShare() {
  const goals = getGoals();
  const title = t('shareGoals', num(YEAR));

  if (!goals.length) {
    return `
    ${appHeader({ title, back: '#/home' })}
    <div class="screen share-screen">
      ${pageHeading(title)}
      <section class="card"><p class="meta">${t('noGoalsToShare')}</p>
        <p><a class="text-link" href="#/goal/new">${t('addGoal')}</a></p></section>
    </div>`;
  }

  const rows = goals.map((g) => `
    <label class="share-row">
      <input type="checkbox" value="${escapeHtml(g.id)}" checked>
      <span class="share-row-text">
        <bdi class="share-row-title">${escapeHtml(g.title)}</bdi>
        <span class="share-row-cat" style="color:${categoryColor(g.category)}">${escapeHtml(categoryLabel(g.category))}</span>
      </span>
    </label>`).join('');

  // The image starts in the look the app is in right now.
  const dark = document.documentElement.dataset.theme === 'dark';
  return `
  ${appHeader({ title, back: '#/home' })}
  <div class="screen share-screen">
    ${pageHeading(title)}
    <div class="share-layout">
      <div class="share-preview">
        <canvas class="share-canvas" role="img" aria-label="${t('sharePreview')}"></canvas>
      </div>
      <div class="share-panel">
        <fieldset class="share-list">
          <legend class="label">${t('chooseGoals')}</legend>
          <div class="card share-rows">${rows}</div>
        </fieldset>
        <fieldset class="share-theme">
          <legend class="label">${t('imageLook')}</legend>
          <div class="segmented two">
            <label class="seg"><input type="radio" name="imageTheme" value="light" ${dark ? '' : 'checked'}><span>${t('themeLight')}</span></label>
            <label class="seg"><input type="radio" name="imageTheme" value="dark" ${dark ? 'checked' : ''}><span>${t('themeDark')}</span></label>
          </div>
        </fieldset>
        <p class="meta share-error" role="status" hidden>${t('chooseOne')}</p>
        <button type="button" class="btn-primary share-btn" hidden>${t('shareImage')}</button>
        <button type="button" class="btn-secondary save-btn">${t('saveImage')}</button>
        <p class="meta share-hint">${t('shareHint')}</p>
      </div>
    </div>
  </div>`;
}

export async function mountShare(root) {
  const canvas = root.querySelector('.share-canvas');
  if (!canvas) return; // no goals yet
  const shareBtn = root.querySelector('.share-btn');
  const saveBtn = root.querySelector('.save-btn');
  const error = root.querySelector('.share-error');
  const boxes = [...root.querySelectorAll('.share-list input')];

  // The latest image as a file, made ahead of time: Safari only lets a page
  // open the share sheet straight after a tap, with no waiting in between.
  let file = null;

  function chosenGoals() {
    const ids = new Set(boxes.filter((b) => b.checked).map((b) => b.value));
    return getGoals().filter((g) => ids.has(g.id));
  }

  function redraw() {
    const goals = chosenGoals();
    const none = goals.length === 0;
    error.hidden = !none; // a note that the image keeps your goals secret
    const theme = root.querySelector('input[name=imageTheme]:checked')?.value || 'light';
    drawShareImage(canvas, goals, getGoals().length, theme);
    file = null;
    canvas.toBlob((blob) => {
      file = new File([blob], FILE_NAME, { type: 'image/png' });
      // Show "Share image" only where this browser can share files.
      shareBtn.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
    }, 'image/png');
  }

  boxes.forEach((b) => b.addEventListener('change', redraw));
  root.querySelectorAll('input[name=imageTheme]').forEach((r) => r.addEventListener('change', redraw));

  shareBtn.addEventListener('click', async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], text: t('shareCaption', num(YEAR), `https://${SITE}`) });
    } catch (err) {
      // "AbortError" means they closed the share sheet: nothing to report.
      if (err.name !== 'AbortError') console.error('Sharing failed:', err);
    }
  });

  // Saving: a temporary link with the "download" attribute, clicked for you.
  saveBtn.addEventListener('click', () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = FILE_NAME;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // Draw once straight away, and again once the fonts have arrived.
  redraw();
  await loadFonts();
  if (canvas.isConnected) redraw();
}
