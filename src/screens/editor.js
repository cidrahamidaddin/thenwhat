/*
  Goal editor: add a new goal (#/goal/new) or edit one (#/goal/<id>).

  renderEditor() builds the form. mountEditor() wires it up:
   - switching kind shows the matching fields
   - "Add a step" / remove buttons for step goals
   - "Add your own..." in the category list shows a text box
   - Save checks the form, then saves and goes back home
*/
import { CATEGORIES, canDelete, DELETE_GRACE_DAYS, isComplete, categoryColor } from '../lib/goals.js';
import { enhanceSelect } from '../components/select.js';
import { confirmDialog, celebrate } from '../components/dialog.js';
import { getGoal, addGoal, updateGoal, deleteGoal, getCustomCategories, getUid } from '../lib/store.js';
import { getSteal, stealTemplate, recordSteal } from '../lib/social.js';
import { escapeHtml } from '../lib/html.js';
import { appHeader, pageHeading } from '../components/header.js';
import { t, num, categoryLabel, toLatinDigits, dateFull } from '../lib/i18n.js';
import { YEAR } from '../lib/dates.js';

const JUNE = 5; // JavaScript months start at 0

const icons = {
  remove: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
};

// The label and help text are keys in i18n.js. Yes/no comes first: it's
// the most common kind, and the one a new goal starts as.
const KINDS = [
  { value: 'yesno', label: 'kindYesno', help: 'kindYesnoHelp' },
  { value: 'number', label: 'kindNumber', help: 'kindNumberHelp' },
  { value: 'steps', label: 'kindSteps', help: 'kindStepsHelp' },
];

const NEW_CATEGORY = '__new';
const MAX_STEPS = 12;

// One row in the steps list. Escaped, because the text was typed by the user.
function stepRow(step = { text: '', done: false }) {
  return `
    <li class="step-row">
      <label class="step-done" title="${t('done')}">
        <input type="checkbox" ${step.done ? 'checked' : ''} aria-label="${t('stepDone')}">
      </label>
      <input type="text" class="step-text" maxlength="60" dir="auto" value="${escapeHtml(step.text)}"
             placeholder="${t('stepPlaceholder')}" aria-label="${t('step')}" autocomplete="off">
      <button type="button" class="icon-btn small remove-step" aria-label="${t('removeStep')}">${icons.remove}</button>
    </li>`;
}

// The bottom of the edit screen: a Delete button when deleting is allowed,
// otherwise a line saying when it will be.
function deleteArea(goal, today) {
  if (canDelete(goal, today)) {
    return `<button type="button" class="text-btn danger delete-goal">${t('deleteGoal')}</button>
      <p class="meta delete-note">${deleteUntil(goal, today)}</p>`;
  }
  return `<p class="meta delete-note">${t('deleteNote')}</p>`;
}

// Tells people how long the Delete button stays, so it doesn't vanish
// without warning.
function deleteUntil(goal, today) {
  if (today.getFullYear() < YEAR) return t('deleteBefore2027');
  if (today.getMonth() === JUNE) return t('deleteJune');
  const last = new Date(new Date(goal.createdAt).getTime() + (DELETE_GRACE_DAYS - 1) * 86_400_000);
  return t('deleteUntil', dateFull(last));
}

function notFound() {
  return `
  ${appHeader({ title: t('goal'), back: '#/home' })}
  <div class="screen">
    ${pageHeading(t('goal'))}
    <section class="card"><p class="meta">${t('goalGone')}</p></section>
  </div>`;
}

// id: a goal's id, 'new', or 'steal' (a new goal copied from someone's
// page; see social.js).
export function renderEditor(id, today) {
  const steal = id === 'steal' ? getSteal() : null;
  const isNew = id === 'new' || id === 'steal';
  const goal = isNew ? null : getGoal(id);
  if (!isNew && !goal) return notFound();

  const g = (steal && stealTemplate(steal.goal)) || goal || { title: '', kind: 'yesno', category: '', why: '', target: '', current: 0, unit: '', steps: [] };
  const steps = g.steps?.length ? g.steps : [{ text: '', done: false }, { text: '', done: false }];

  const kindButtons = KINDS.map((k) => `
    <label class="seg">
      <input type="radio" name="kind" value="${k.value}" ${g.kind === k.value ? 'checked' : ''}>
      <span>${t(k.label)}</span>
    </label>`).join('');

  const categoryNames = [...Object.keys(CATEGORIES), ...getCustomCategories()];
  // A goal's category might be a custom one we haven't listed yet.
  if (g.category && !categoryNames.includes(g.category)) categoryNames.push(g.category);
  const categoryOptions = categoryNames.map((c) =>
    `<option value="${escapeHtml(c)}" ${c === g.category ? 'selected' : ''}>${escapeHtml(categoryLabel(c))}</option>`).join('');

  return `
  ${appHeader({ title: isNew ? t('newGoal') : t('editGoal'), back: isNew ? '#/home' : `#/goal/${encodeURIComponent(id)}`, backLabel: t('backNoSave') })}
  <div class="screen editor-screen">
    ${pageHeading(isNew ? t('newGoal') : t('editGoal'))}
    ${steal ? `<p class="meta steal-note">${t('stealNote', `<bdi>${escapeHtml(steal.ownerName)}</bdi>`)}</p>`
      : isNew ? `<a class="import-link editor-import" href="#/import">${t('importFromEditor')}</a>` : ''}

    <form class="goal-form" novalidate data-id="${isNew ? '' : escapeHtml(id)}" ${steal ? 'data-steal' : ''}>
      <label class="field">
        <span class="label">${t('goal')}</span>
        <input name="title" maxlength="80" dir="auto" value="${escapeHtml(g.title)}" placeholder="${t('titlePlaceholder', num(YEAR))}" autocomplete="off">
      </label>
      <p class="error" data-error="title" hidden></p>

      <fieldset class="field">
        <legend class="label">${t('kind')}</legend>
        <div class="segmented">${kindButtons}</div>
        <p class="meta kind-help"></p>
      </fieldset>

      <section data-kind="number" class="kind-fields">
        <div class="field-row">
          <label class="field">
            <span class="label">${t('target')}</span>
            <input name="target" inputmode="numeric" value="${g.target === '' || g.target == null ? '' : num(g.target)}" placeholder="${t('targetPlaceholder')}" autocomplete="off">
          </label>
          <label class="field">
            <span class="label">${t('ofWhat')} <span class="optional">${t('optional')}</span></span>
            <input name="unit" maxlength="20" dir="auto" value="${escapeHtml(g.unit ?? '')}" placeholder="${t('ofWhatPlaceholder')}" autocomplete="off">
          </label>
        </div>
        <p class="error" data-error="target" hidden></p>
        <label class="field">
          <span class="label">${t('soFar')}</span>
          <input name="current" inputmode="numeric" value="${num(g.current ?? 0)}" autocomplete="off">
        </label>
        <p class="error" data-error="current" hidden></p>
      </section>

      <section data-kind="steps" class="kind-fields">
        <span class="label">${t('steps')}</span>
        <ol class="steps-list">${steps.map(stepRow).join('')}</ol>
        <button type="button" class="text-btn add-step">${t('addStep')}</button>
        <p class="error" data-error="steps" hidden></p>
      </section>

      <section data-kind="yesno" class="kind-fields">
        <label class="achieved-row">
          <input type="checkbox" name="achieved" ${g.achieved ? 'checked' : ''}>
          <span>${t('achievedLabel')}</span>
        </label>
      </section>

      <label class="field">
        <span class="label">${t('category')}</span>
        <select name="category">
          <option value="" disabled ${g.category ? '' : 'selected'}>${t('chooseCategory')}</option>
          ${categoryOptions}
          <option value="${NEW_CATEGORY}">${t('addOwnCategory')}</option>
        </select>
      </label>
      <label class="field" data-new-category hidden>
        <span class="label">${t('newCategory')}</span>
        <input name="newCategory" maxlength="24" dir="auto" placeholder="${t('newCategoryPlaceholder')}" autocomplete="off">
      </label>
      <p class="error" data-error="category" hidden></p>

      <label class="field">
        <span class="label">${t('why')} <span class="optional">${t('optional')} · ${t('whyPrivate')}</span></span>
        <textarea name="why" rows="2" maxlength="140" dir="auto" placeholder="${t('whyPlaceholder')}">${escapeHtml(g.why ?? '')}</textarea>
      </label>

      <label class="achieved-row show-row">
        <input type="checkbox" name="shown" ${g.hidden ? '' : 'checked'}>
        <span>${t('showOnPage')}</span>
      </label>

      ${isNew ? '' : goalDates(goal)}
      <button type="submit" class="btn-primary">${isNew ? t('addGoalButton') : t('saveChanges')}</button>
      ${isNew ? `<p class="meta delete-note">${t(today.getFullYear() < YEAR ? 'deleteBefore2027' : 'deleteNewNote')}</p>` : deleteArea(goal, today)}
    </form>
  </div>`;
}

// "Added December 14, 2026 · Achieved March 15, 2027"
function goalDates(goal) {
  const parts = [];
  if (goal.createdAt) parts.push(t('addedOn', dateFull(new Date(goal.createdAt))));
  if (goal.completedAt && isComplete(goal)) parts.push(t('achievedOn', dateFull(new Date(goal.completedAt))));
  return parts.length ? `<p class="meta goal-dates">${parts.join(' · ')}</p>` : '';
}

// Whole numbers only: "12" → 12, "abc" or "1.5" → NaN.
// Arabic digits are accepted too: "١٢" → 12.
const wholeNumber = (text) => {
  const latin = toLatinDigits(text);
  return /^\s*\d+\s*$/.test(latin) ? Number(latin) : NaN;
};

// leaveTo(hash) goes to another screen without leaving this form behind
// the back button (see main.js).
export function mountEditor(root, { leaveTo = (h) => { location.hash = h; } } = {}) {
  const form = root.querySelector('.goal-form');
  if (!form) return; // the "not found" screen has no form
  const id = form.dataset.id;
  const list = form.querySelector('.steps-list');
  const addStepBtn = form.querySelector('.add-step');

  // --- Show the fields for the chosen kind ---------------------------------
  function showKind() {
    const kind = form.elements.kind.value;
    form.querySelectorAll('.kind-fields').forEach((s) => { s.hidden = s.dataset.kind !== kind; });
    form.querySelector('.kind-help').textContent = t(KINDS.find((k) => k.value === kind).help);
  }
  form.querySelectorAll('input[name="kind"]').forEach((r) => r.addEventListener('change', showKind));
  showKind();

  // --- Steps: add and remove rows ------------------------------------------
  function updateStepButtons() {
    addStepBtn.hidden = list.children.length >= MAX_STEPS;
  }
  addStepBtn.addEventListener('click', () => {
    list.insertAdjacentHTML('beforeend', stepRow());
    list.lastElementChild.querySelector('.step-text').focus();
    updateStepButtons();
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('.remove-step');
    if (btn) { btn.closest('.step-row').remove(); updateStepButtons(); }
  });
  updateStepButtons();

  // --- Category: "Add your own..." shows a text box -------------------------
  const newCatField = form.querySelector('[data-new-category]');
  enhanceSelect(form.elements.category, {
    decorate: (v) => (v === NEW_CATEGORY
      ? '<svg class="picker-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
      : `<span class="picker-dot" style="background:${categoryColor(v)}"></span>`),
  });
  form.elements.category.addEventListener('change', () => {
    newCatField.hidden = form.elements.category.value !== NEW_CATEGORY;
    if (!newCatField.hidden) form.elements.newCategory.focus();
  });

  // --- Errors ----------------------------------------------------------------
  // Each field has its own error line right under it (data-error="target" etc).
  // The field itself gets aria-invalid, which outlines it in red (see app.css)
  // and tells screen readers it has a problem.
  const ERROR_FIELDS = {
    title: () => form.elements.title,
    target: () => form.elements.target,
    current: () => form.elements.current,
    steps: () => list.querySelector('.step-text'),
    category: () => (form.elements.category.value === NEW_CATEGORY ? form.elements.newCategory : form.elements.category),
  };

  function showError(key, message) {
    const el = form.querySelector(`[data-error="${key}"]`);
    el.id = `error-${key}`;
    el.textContent = message;
    el.hidden = !message;
    const field = ERROR_FIELDS[key]();
    if (!field) return;
    if (message) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', el.id); // screen readers read the error with the field
    } else {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
  }

  // As soon as you start fixing a field, its error goes away.
  form.addEventListener('input', (e) => {
    const key = Object.keys(ERROR_FIELDS).find((k) => ERROR_FIELDS[k]() === e.target);
    if (key) showError(key, '');
  });

  // --- Save --------------------------------------------------------------------
  form.addEventListener('submit', (e) => {
    e.preventDefault(); // stop the browser from reloading the page
    const f = form.elements;
    const kind = f.kind.value;
    let ok = true;
    const fail = (key, msg) => { showError(key, msg); ok = false; };
    Object.keys(ERROR_FIELDS).forEach((k) => showError(k, ''));

    const title = f.title.value.trim();
    if (!title) fail('title', t('errTitle'));

    const goal = { title, kind, why: f.why.value.trim() };
    if (!f.shown.checked) goal.hidden = true;

    if (kind === 'number') {
      const target = wholeNumber(f.target.value);
      const current = f.current.value.trim() === '' ? 0 : wholeNumber(f.current.value);
      if (!(target >= 1)) fail('target', t('errTarget'));
      if (Number.isNaN(current)) fail('current', t('errCurrent'));
      Object.assign(goal, { target, current, unit: f.unit.value.trim() });
    } else if (kind === 'yesno') {
      goal.achieved = f.achieved.checked;
    } else if (kind === 'steps') {
      goal.steps = [...list.querySelectorAll('.step-row')]
        .map((row) => ({ text: row.querySelector('.step-text').value.trim(), done: row.querySelector('input[type=checkbox]').checked }))
        .filter((s) => s.text);
      if (goal.steps.length < 2) fail('steps', t('errSteps'));
    }

    let category = f.category.value;
    if (category === NEW_CATEGORY) category = f.newCategory.value.trim();
    if (!category) fail('category', t('errCategory'));
    goal.category = category;

    if (!ok) {
      // Jump to the first field with a problem.
      const first = form.querySelector('[aria-invalid="true"]');
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      first?.focus({ preventScroll: true });
      return;
    }
    // Just finished a number or step goal (it wasn't complete before)?
    const before = id ? getGoal(id) : null;
    const justFinished = isComplete(goal) && !(before && isComplete(before));
    // Remember the day it was achieved (kept if it was already complete;
    // dropped if it's no longer complete).
    if (justFinished) goal.completedAt = new Date().toISOString();
    else if (isComplete(goal)) goal.completedAt = before?.completedAt;
    if (id) updateGoal(id, goal);
    else {
      const newId = addGoal(goal);
      if (form.hasAttribute('data-steal')) recordSteal(getUid(), newId);
    }
    // A new goal: back to the list. An edited one: back to its page.
    leaveTo(id ? `#/goal/${encodeURIComponent(id)}` : '#/home');
    if (justFinished) celebrate();
  });

  // --- Delete --------------------------------------------------------------------
  // "async" lets us "await" the pop-up: the code pauses until a button is tapped.
  form.querySelector('.delete-goal')?.addEventListener('click', async () => {
    const title = getGoal(id)?.title ?? t('thisGoal');
    const ok = await confirmDialog({
      title: t('deleteTitle'),
      message: t('deleteMessage', title),
      confirmLabel: t('delete'),
      danger: true,
    });
    if (ok) {
      deleteGoal(id);
      leaveTo('#/home');
    }
  });
}
