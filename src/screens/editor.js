/*
  Goal editor: add a new goal (#/goal/new) or edit one (#/goal/<id>).

  renderEditor() builds the form. mountEditor() wires it up:
   - switching kind shows the matching fields
   - "Add a step" / remove buttons for step goals
   - "Add your own..." in the category list shows a text box
   - Save checks the form, then saves and goes back home
*/
import { CATEGORIES, canDelete } from '../lib/goals.js';
import { confirmDialog } from '../components/dialog.js';
import { getGoal, addGoal, updateGoal, deleteGoal, getCustomCategories } from '../lib/store.js';
import { escapeHtml } from '../lib/html.js';

const icons = {
  back: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`,
  remove: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
};

const KINDS = [
  { value: 'number', label: 'Number', help: 'Count up to a target, like reading 12 books.' },
  { value: 'steps', label: 'Steps', help: 'Tick off smaller pieces, like join a gym, then run a 5K.' },
  { value: 'yesno', label: 'Yes/no', help: 'Marked achieved or not in December, like keeping a GPA.' },
];

const NEW_CATEGORY = '__new';
const MAX_STEPS = 12;

// One row in the steps list. Escaped, because the text was typed by the user.
function stepRow(step = { text: '', done: false }) {
  return `
    <li class="step-row">
      <label class="step-done" title="Done">
        <input type="checkbox" ${step.done ? 'checked' : ''} aria-label="Step done">
      </label>
      <input type="text" class="step-text" maxlength="60" value="${escapeHtml(step.text)}"
             placeholder="A smaller step" aria-label="Step" autocomplete="off">
      <button type="button" class="icon-btn small remove-step" aria-label="Remove step">${icons.remove}</button>
    </li>`;
}

// The bottom of the edit screen: a Delete button when deleting is allowed,
// otherwise a line saying when it will be.
function deleteArea(goal, today) {
  if (canDelete(goal, today)) {
    return '<button type="button" class="text-btn danger delete-goal">Delete goal</button>';
  }
  return `<p class="meta delete-note">You can delete goals in June, at the halfway point.
          In December's review you can also let any goal go.</p>`;
}

function notFound() {
  return `
  <div class="screen">
    <header class="app-bar"><a class="icon-btn" href="#/home" aria-label="Back to home">${icons.back}</a>
      <h1>Goal</h1><span class="app-bar-spacer"></span></header>
    <section class="card"><p class="meta">This goal doesn't exist any more.</p></section>
  </div>`;
}

export function renderEditor(id, today) {
  const isNew = id === 'new';
  const goal = isNew ? null : getGoal(id);
  if (!isNew && !goal) return notFound();

  const g = goal || { title: '', kind: 'number', category: '', why: '', target: '', current: 0, unit: '', steps: [] };
  const steps = g.steps?.length ? g.steps : [{ text: '', done: false }, { text: '', done: false }];

  const kindButtons = KINDS.map((k) => `
    <label class="seg">
      <input type="radio" name="kind" value="${k.value}" ${g.kind === k.value ? 'checked' : ''}>
      <span>${k.label}</span>
    </label>`).join('');

  const categoryNames = [...Object.keys(CATEGORIES), ...getCustomCategories()];
  // A goal's category might be a custom one we haven't listed yet.
  if (g.category && !categoryNames.includes(g.category)) categoryNames.push(g.category);
  const categoryOptions = categoryNames.map((c) =>
    `<option value="${escapeHtml(c)}" ${c === g.category ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('');

  return `
  <div class="screen editor-screen">
    <header class="app-bar">
      <a class="icon-btn" href="#/home" aria-label="Back without saving">${icons.back}</a>
      <h1>${isNew ? 'New goal' : 'Edit goal'}</h1>
      <span class="app-bar-spacer"></span>
    </header>

    <form class="goal-form" novalidate data-id="${isNew ? '' : escapeHtml(id)}">
      <label class="field">
        <span class="label">Goal</span>
        <input name="title" maxlength="80" value="${escapeHtml(g.title)}" placeholder="What do you want to do in 2027?" autocomplete="off">
      </label>
      <p class="error" data-error="title" hidden></p>

      <fieldset class="field">
        <legend class="label">Kind</legend>
        <div class="segmented">${kindButtons}</div>
        <p class="meta kind-help"></p>
      </fieldset>

      <section data-kind="number" class="kind-fields">
        <div class="field-row">
          <label class="field">
            <span class="label">Target</span>
            <input name="target" inputmode="numeric" value="${escapeHtml(g.target ?? '')}" placeholder="e.g. 12" autocomplete="off">
          </label>
          <label class="field">
            <span class="label">Of what <span class="optional">(optional)</span></span>
            <input name="unit" maxlength="20" value="${escapeHtml(g.unit ?? '')}" placeholder="e.g. books" autocomplete="off">
          </label>
        </div>
        <p class="error" data-error="target" hidden></p>
        <label class="field">
          <span class="label">So far</span>
          <input name="current" inputmode="numeric" value="${escapeHtml(g.current ?? 0)}" autocomplete="off">
        </label>
        <p class="error" data-error="current" hidden></p>
      </section>

      <section data-kind="steps" class="kind-fields">
        <span class="label">Steps</span>
        <ol class="steps-list">${steps.map(stepRow).join('')}</ol>
        <button type="button" class="text-btn add-step">Add a step</button>
        <p class="error" data-error="steps" hidden></p>
      </section>

      <label class="field">
        <span class="label">Category</span>
        <select name="category">
          <option value="" disabled ${g.category ? '' : 'selected'}>Choose a category</option>
          ${categoryOptions}
          <option value="${NEW_CATEGORY}">Add your own...</option>
        </select>
      </label>
      <label class="field" data-new-category hidden>
        <span class="label">New category</span>
        <input name="newCategory" maxlength="24" placeholder="e.g. Travel" autocomplete="off">
      </label>
      <p class="error" data-error="category" hidden></p>

      <label class="field">
        <span class="label">Why <span class="optional">(optional)</span></span>
        <textarea name="why" rows="2" maxlength="140" placeholder="Why does this goal matter to you? You'll see it at each check-in.">${escapeHtml(g.why ?? '')}</textarea>
      </label>

      <button type="submit" class="btn-primary">${isNew ? 'Add goal' : 'Save changes'}</button>
      ${isNew ? '' : deleteArea(goal, today)}
    </form>
  </div>`;
}

// Whole numbers only: "12" → 12, "abc" or "1.5" → NaN
const wholeNumber = (text) => (/^\s*\d+\s*$/.test(text) ? Number(text) : NaN);

export function mountEditor(root) {
  const form = root.querySelector('.goal-form');
  if (!form) return; // the "not found" screen has no form
  const id = form.dataset.id;
  const list = form.querySelector('.steps-list');
  const addStepBtn = form.querySelector('.add-step');

  // --- Show the fields for the chosen kind ---------------------------------
  function showKind() {
    const kind = form.elements.kind.value;
    form.querySelectorAll('.kind-fields').forEach((s) => { s.hidden = s.dataset.kind !== kind; });
    form.querySelector('.kind-help').textContent = KINDS.find((k) => k.value === kind).help;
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
    if (!title) fail('title', 'Give your goal a name.');

    const goal = { title, kind, why: f.why.value.trim() };

    if (kind === 'number') {
      const target = wholeNumber(f.target.value);
      const current = f.current.value.trim() === '' ? 0 : wholeNumber(f.current.value);
      if (!(target >= 1)) fail('target', 'The target needs to be a whole number, 1 or more.');
      if (Number.isNaN(current)) fail('current', '"So far" needs to be a whole number.');
      Object.assign(goal, { target, current, unit: f.unit.value.trim() });
    } else if (kind === 'steps') {
      goal.steps = [...list.querySelectorAll('.step-row')]
        .map((row) => ({ text: row.querySelector('.step-text').value.trim(), done: row.querySelector('input[type=checkbox]').checked }))
        .filter((s) => s.text);
      if (goal.steps.length < 2) fail('steps', 'Add at least two steps.');
    }

    let category = f.category.value;
    if (category === NEW_CATEGORY) category = f.newCategory.value.trim();
    if (!category) fail('category', 'Pick a category, or add your own.');
    goal.category = category;

    if (!ok) {
      // Jump to the first field with a problem.
      const first = form.querySelector('[aria-invalid="true"]');
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      first?.focus({ preventScroll: true });
      return;
    }
    if (id) updateGoal(id, goal); else addGoal(goal);
    location.hash = '#/home';
  });

  // --- Delete --------------------------------------------------------------------
  // "async" lets us "await" the pop-up: the code pauses until a button is tapped.
  form.querySelector('.delete-goal')?.addEventListener('click', async () => {
    const title = getGoal(id)?.title ?? 'this goal';
    const ok = await confirmDialog({
      title: 'Delete this goal?',
      message: `"${title}" and its progress will be removed. This can't be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (ok) {
      deleteGoal(id);
      location.hash = '#/home';
    }
  });
}
