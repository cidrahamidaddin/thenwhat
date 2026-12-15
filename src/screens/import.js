/*
  "Add from a list" (#/import): turn a list you already wrote somewhere else
  into goals, from pasted text or from a photo.

  1. Paste your list, or pick a photo. A photo is read on your phone by
     Tesseract (nothing is uploaded), and the text it finds goes into the
     box, so you can fix any misread words.
  2. "Find goals" splits the text into lines, one goal per line, and drops
     list markers like "1.", "-" or "•".
  3. You untick anything that isn't a goal, fix the wording, pick a category,
     and add them all. They start as yes/no goals; you can change any of
     them afterwards in the goal editor.
*/
import { appHeader, pageHeading } from '../components/header.js';
import { addGoal, getCustomCategories } from '../lib/store.js';
import { CATEGORIES, categoryColor } from '../lib/goals.js';
import { enhanceSelect } from '../components/select.js';
import { escapeHtml } from '../lib/html.js';
import { t, num, getLang, categoryLabel } from '../lib/i18n.js';

const MAX_GOALS = 30;
const MAX_TITLE = 80; // the same limit as the goal editor and firestore.rules

// "1. Read 12 books" → "Read 12 books". Removes, at the start of a line:
// bullets (- * • · – —), tick boxes ([ ] ☐ ☑ ✓), and numbering like
// "1." "2)" "3 -" "a." (Arabic digits too: "١.").
export function parseGoals(text) {
  const marker = /^\s*(?:[-*•·–—▪●○◦]+|\[[ xX✓]?\]|[☐☑☒✓✔]|(?:\d+|[٠-٩]+|[a-zA-Z])\s*[.)\-:،]+)\s*/;
  const seen = new Set();
  const goals = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw;
    // strip markers repeatedly: "- 1. Read" → "Read"
    for (let i = 0; i < 3; i++) line = line.replace(marker, '');
    line = line.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
    if (line.length < 2 || seen.has(line.toLowerCase())) continue;
    seen.add(line.toLowerCase());
    goals.push(line);
    if (goals.length === MAX_GOALS) break;
  }
  return goals;
}

export function renderImport() {
  const title = t('importTitle');
  const categoryNames = [...Object.keys(CATEGORIES), ...getCustomCategories()];
  const options = categoryNames.map((c) =>
    `<option value="${escapeHtml(c)}">${escapeHtml(categoryLabel(c))}</option>`).join('');

  return `
  ${appHeader({ title, back: '#/home' })}
  <div class="screen import-screen">
    ${pageHeading(title)}

    <section class="import-step goal-form">
      <p class="meta">${t('importIntro')}</p>
      <label class="field">
        <span class="label">${t('importPaste')}</span>
        <textarea name="list" rows="7" dir="auto" placeholder="${escapeHtml(t('importPlaceholder'))}"></textarea>
      </label>
      <label class="btn-secondary photo-btn">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M9 6l1.5-2h3L15 6"/></svg>
        <span>${t('importPhoto')}</span>
        <input type="file" accept="image/*" class="visually-hidden photo-input">
      </label>
      <p class="meta photo-status" role="status" hidden></p>
      <button type="button" class="btn-primary find-btn">${t('importFind')}</button>
      <p class="error find-error" role="alert" hidden>${t('importNothing')}</p>
    </section>

    <section class="import-review goal-form" hidden>
      <h2 class="section-title">${t('importReview')}</h2>
      <p class="meta">${t('importReviewHelp')}</p>
      <ul class="card import-list"></ul>
      <label class="field">
        <span class="label">${t('category')}</span>
        <select name="category">
          <option value="" disabled selected>${t('chooseCategory')}</option>
          ${options}
        </select>
      </label>
      <p class="error category-error" role="alert" hidden>${t('errCategory')}</p>
      <button type="button" class="btn-primary add-btn"></button>
      <button type="button" class="text-btn edit-list">${t('importBack')}</button>
    </section>
  </div>`;
}

const row = (text, i) => `
  <li class="import-row">
    <input type="checkbox" checked aria-label="${escapeHtml(t('importKeep'))}">
    <input type="text" value="${escapeHtml(text)}" maxlength="${MAX_TITLE}" dir="auto" aria-label="${escapeHtml(t('goal'))} ${num(i + 1)}">
  </li>`;

export function mountImport(root) {
  const $ = (sel) => root.querySelector(sel);
  const box = $('textarea[name=list]');
  const step = $('.import-step');
  const review = $('.import-review');
  const list = $('.import-list');
  const addBtn = $('.add-btn');
  const status = $('.photo-status');
  enhanceSelect($('select[name=category]'), {
    decorate: (v) => `<span class="picker-dot" style="background:${categoryColor(v)}"></span>`,
  });

  // How many ticked goals have text, for the "Add 4 goals" button.
  const chosen = () => [...list.querySelectorAll('.import-row')]
    .filter((r) => r.querySelector('[type=checkbox]').checked)
    .map((r) => r.querySelector('[type=text]').value.trim())
    .filter(Boolean);
  const updateButton = () => {
    const n = chosen().length;
    addBtn.textContent = t('importAdd', n);
    addBtn.disabled = n === 0;
  };

  $('.find-btn').addEventListener('click', () => {
    const goals = parseGoals(box.value);
    $('.find-error').hidden = goals.length > 0;
    if (!goals.length) return;
    list.innerHTML = goals.map(row).join('');
    step.hidden = true;
    review.hidden = false;
    updateButton();
    window.scrollTo(0, 0);
  });
  list.addEventListener('input', updateButton);
  list.addEventListener('change', updateButton);

  $('.edit-list').addEventListener('click', () => {
    review.hidden = true;
    step.hidden = false;
  });

  $('select[name=category]').addEventListener('change', () => { $('.category-error').hidden = true; });

  addBtn.addEventListener('click', () => {
    const category = $('select[name=category]').value;
    if (!category) { $('.category-error').hidden = false; return; }
    // Each one a millisecond apart, so they keep the list's order on the
    // home screen (goals are sorted by when they were added).
    const now = Date.now();
    chosen().forEach((title, i) => addGoal({
      title, kind: 'yesno', category, why: '', createdAt: new Date(now + i).toISOString(),
    }));
    location.hash = '#/home';
  });

  // ---- Reading a photo --------------------------------------------------------
  $('.photo-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so picking the same photo again still works
    if (!file) return;
    const show = (text) => { status.hidden = false; status.textContent = text; };
    show(t('importReading', 0));
    let worker;
    try {
      // Loaded only when needed: the reader is a few megabytes.
      const { createWorker } = await import('tesseract.js');
      const langs = getLang() === 'ar' ? ['ara', 'eng'] : ['eng'];
      worker = await createWorker(langs, 1, {
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract/',
        langPath: '/tesseract/lang',
        logger: (m) => {
          if (m.status === 'recognizing text') show(t('importReading', Math.round(m.progress * 100)));
        },
      });
      const { data } = await worker.recognize(file);
      const text = data.text.trim();
      if (!text) { show(t('importPhotoEmpty')); return; }
      box.value = box.value.trim() ? `${box.value.trim()}\n${text}` : text;
      show(t('importPhotoDone'));
    } catch (err) {
      console.error('Reading the photo failed:', err);
      show(t('importPhotoFailed'));
    } finally {
      worker?.terminate();
    }
  });
}
