/*
  A note about a month ("January was rough but I kept going"). Optional.
  Asked in the month's last weekly check (weekCheck.js) and on the jar tab
  (jar.js), where it can be added or changed later too.

    monthNoteArea(m)            the note with "Edit", or "+ Add a note"
    openMonthNote(button, after)  swaps the button for a one-line form
*/
import { getMonthNotes, setMonthNote, MONTH_NOTE_MAX } from '../lib/store.js';
import { escapeHtml } from '../lib/html.js';
import { t, monthName } from '../lib/i18n.js';

export function monthNoteArea(m) {
  const note = getMonthNotes()[m];
  return `<div class="month-note-area">${note
    ? `<p class="meta month-note-label">${t('monthNoteLabel', monthName(m))}</p>
       <p class="note-text" dir="auto">${escapeHtml(note)}</p>
       <button type="button" class="wk-note-btn month-note-btn" data-month="${m}">${t('weekEditNote')}</button>`
    : `<button type="button" class="wk-note-btn wk-add-note month-note-btn" data-month="${m}">${t('monthAddNote', monthName(m))}</button>`}</div>`;
}

export function openMonthNote(button, after) {
  const area = button.closest('.month-note-area');
  const m = Number(button.dataset.month);
  const old = area.innerHTML;
  area.innerHTML = `
    <form class="wk-note-form month-note-form">
      <input type="text" name="note" maxlength="${MONTH_NOTE_MAX}" dir="auto" autocomplete="off"
        placeholder="${t('monthNotePlaceholder')}" aria-label="${t('monthNoteLabel', monthName(m))}" value="${escapeHtml(getMonthNotes()[m] || '')}">
      <button type="submit" class="wk-note-save">${t('weekSave')}</button>
      <button type="button" class="wk-note-cancel">${t('weekCancel')}</button>
    </form>`;
  const form = area.querySelector('form');
  form.note.focus();
  form.querySelector('.wk-note-cancel').addEventListener('click', () => { area.innerHTML = old; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setMonthNote(m, form.note.value);
    after();
  });
}
