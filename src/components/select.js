/*
  The app's own drop-down list, used instead of the phone's built-in one
  (the iPhone's spinning wheel). It looks like the rest of the app: a card
  with a colored dot before each category.

  How it works: the real <select> stays in the form, hidden, and still holds
  the value, so the code that reads form.elements.category.value doesn't
  change. We draw a button and a list next to it. Picking an item sets the
  hidden select's value and fires its "change" event, just like the real one.

  It follows the "listbox" pattern, so screen readers and keyboards work:
  the arrow keys move through the list, Enter picks, Escape closes.
*/
import { escapeHtml } from '../lib/html.js';

const chevron = `<svg class="picker-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
const check = `<svg class="picker-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;

// decorate(value) returns HTML to put before an item's label (a dot, an icon).
let count = 0;
export function enhanceSelect(select, { decorate = () => '' } = {}) {
  const id = `picker-${++count}`;
  const placeholder = [...select.options].find((o) => o.disabled && !o.value)?.textContent || '';
  const items = [...select.options].filter((o) => !o.disabled);

  const wrap = document.createElement('div');
  wrap.className = 'picker';
  wrap.innerHTML = `
    <button type="button" class="picker-btn" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}">
      <span class="picker-value"></span>${chevron}
    </button>
    <ul class="picker-menu" role="listbox" id="${id}" hidden>
      ${items.map((o) => `
        <li role="option" tabindex="-1" data-value="${escapeHtml(o.value)}">
          ${decorate(o.value)}<span class="picker-label">${escapeHtml(o.textContent)}</span>${check}
        </li>`).join('')}
    </ul>`;
  // Put it after the <label> that holds the select, not inside it: tapping
  // inside a label "clicks" its select, and on iPhone that would open the
  // built-in wheel. Tapping the label's text focuses our button instead.
  const labelEl = select.closest('label');
  (labelEl || select).after(wrap);

  // Hide the real select, but keep it in the form. If something focuses it
  // (the editor does, to show a mistake), pass the focus to our button.
  select.classList.add('visually-hidden');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const btn = wrap.querySelector('.picker-btn');
  const menu = wrap.querySelector('.picker-menu');
  const options = [...menu.querySelectorAll('[role=option]')];
  labelEl?.addEventListener('click', (e) => { e.preventDefault(); btn.focus(); });
  const label = labelEl?.querySelector('.label');
  if (label) { label.id ||= `${id}-label`; btn.setAttribute('aria-labelledby', `${label.id} ${id}-value`); }
  wrap.querySelector('.picker-value').id = `${id}-value`;

  // Show the chosen item on the button (or the placeholder if none).
  function update() {
    const chosen = options.find((o) => o.dataset.value === select.value);
    wrap.querySelector('.picker-value').innerHTML = chosen
      ? chosen.innerHTML.replace(check, '')
      : `<span class="picker-placeholder">${escapeHtml(placeholder)}</span>`;
    options.forEach((o) => o.setAttribute('aria-selected', String(o === chosen)));
  }

  function open() {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    // Open upward if there isn't room below.
    wrap.classList.remove('up');
    const below = window.innerHeight - btn.getBoundingClientRect().bottom;
    if (below < Math.min(menu.scrollHeight, 320) + 16) wrap.classList.add('up');
    (options.find((o) => o.getAttribute('aria-selected') === 'true') || options[0])?.focus();
    document.addEventListener('pointerdown', outside, true);
  }
  function close(focusButton = true) {
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    if (focusButton) btn.focus();
  }
  const outside = (e) => { if (!wrap.contains(e.target)) close(false); };

  function choose(value) {
    select.value = value;
    update();
    close();
    // Tell the form, the same way a real select would.
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  btn.addEventListener('click', () => (menu.hidden ? open() : close()));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
  });
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('[role=option]');
    if (item) choose(item.dataset.value);
  });
  menu.addEventListener('keydown', (e) => {
    const i = options.indexOf(document.activeElement);
    const go = (n) => { e.preventDefault(); options[Math.max(0, Math.min(options.length - 1, n))].focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(options.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (i >= 0) choose(options[i].dataset.value); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close(false);
  });

  select.addEventListener('focus', () => btn.focus());
  // The editor marks a mistake with aria-invalid on the select: copy it over,
  // so the button gets the red outline.
  new MutationObserver(() => {
    if (select.hasAttribute('aria-invalid')) btn.setAttribute('aria-invalid', 'true');
    else btn.removeAttribute('aria-invalid');
  }).observe(select, { attributes: true, attributeFilter: ['aria-invalid'] });

  update();
}
