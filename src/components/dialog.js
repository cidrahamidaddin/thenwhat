/*
  An in-app confirm pop-up, used instead of the browser's plain confirm().

  It uses the HTML <dialog> element. dialog.showModal() opens it on top of
  the page and the browser does the hard parts for us: it dims the page
  behind it (the ::backdrop), keeps keyboard focus inside the pop-up, and
  closes it when Escape is pressed.

  Usage:
    const ok = await confirmDialog({ title: 'Delete goal?', message: '...', confirmLabel: 'Delete' });
    if (ok) { ... }

  It returns a Promise: "await" pauses until the user taps a button,
  then gives back true (confirm) or false (cancel).
*/
import { escapeHtml } from '../lib/html.js';
import { t } from '../lib/i18n.js';

export function confirmDialog({ title, message, confirmLabel = t('ok'), cancelLabel = t('cancel'), danger = false }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal';
    dialog.setAttribute('aria-labelledby', 'modal-title');
    dialog.innerHTML = `
      <form method="dialog">
        <h2 id="modal-title">${escapeHtml(title)}</h2>
        <p class="modal-message">${escapeHtml(message)}</p>
        <div class="modal-actions">
          <button value="cancel" class="modal-btn" autofocus>${escapeHtml(cancelLabel)}</button>
          <button value="confirm" class="modal-btn ${danger ? 'is-danger' : 'is-primary'}">${escapeHtml(confirmLabel)}</button>
        </div>
      </form>`;

    // <form method="dialog"> closes the dialog when a button is pressed and
    // sets dialog.returnValue to that button's value.
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'confirm');
      dialog.remove();
    });
    // Tapping the dimmed area outside the box counts as Cancel.
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close('cancel');
    });

    document.body.append(dialog);
    dialog.showModal();
  });
}
