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

// cancelLabel: null shows only one button (a message, not a question).
export function confirmDialog({ title, message, confirmLabel = t('ok'), cancelLabel = t('cancel'), danger = false }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal';
    dialog.setAttribute('aria-labelledby', 'modal-title');
    dialog.innerHTML = `
      <form method="dialog">
        <h2 id="modal-title">${escapeHtml(title)}</h2>
        ${message ? `<p class="modal-message">${escapeHtml(message)}</p>` : ''}
        <div class="modal-actions ${cancelLabel === null ? 'one' : ''}">
          ${cancelLabel === null ? '' : `<button value="cancel" class="modal-btn" autofocus>${escapeHtml(cancelLabel)}</button>`}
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

// A short list of choices (the ⋯ menu on someone's page). Resolves with the
// chosen item's value, or null for Cancel.
//   const v = await menuDialog({ title, items: [{ value: 'block', label: 'Block', danger: true }] });
export function menuDialog({ title, items }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal menu-modal';
    dialog.setAttribute('aria-labelledby', 'modal-title');
    dialog.innerHTML = `
      <form method="dialog">
        <h2 id="modal-title">${title}</h2>
        <div class="menu-items">
          ${items.map((i) => `<button value="${escapeHtml(i.value)}" class="modal-btn ${i.danger ? 'is-danger' : ''}">${i.label}</button>`).join('')}
          <button value="cancel" class="modal-btn" autofocus>${escapeHtml(t('cancel'))}</button>
        </div>
      </form>`;
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue && dialog.returnValue !== 'cancel' ? dialog.returnValue : null);
      dialog.remove();
    });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close('cancel'); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// The pop-up shown when a number or step goal reaches 100%: a star that
// pops in and spins, little sparkles flying out, and a message.
// (The sparkles are 8 small dots; CSS moves each one in its own direction.)
export function celebrate() {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal celebrate';
  dialog.setAttribute('aria-labelledby', 'modal-title');
  const sparkles = Array.from({ length: 8 }, (_, i) => `<span class="sparkle" style="--i:${i}"></span>`).join('');
  dialog.innerHTML = `
    <form method="dialog">
      <div class="star-wrap" aria-hidden="true">
        ${sparkles}
        <svg class="star" viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg>
      </div>
      <h2 id="modal-title">${escapeHtml(t('congratsTitle'))}</h2>
      <p class="modal-message">${escapeHtml(t('congratsMessage'))}</p>
      <button value="ok" class="modal-btn is-primary" autofocus>${escapeHtml(t('congratsButton'))}</button>
    </form>`;
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
  confetti();
}

// Confetti across the whole screen: 120 small paper pieces, each with its
// own random spot, color, size, speed and spin, falling once and then removed.
// It's a "popover" so it sits in the browser's top layer, above the pop-up.
const CONFETTI_COLORS = ['#6AB0AF', '#F5A89A', '#F2D06B', '#3F8F8E', '#E0B23E', '#A6D6D3', '#F9CFC5']; // the jar's teal, salmon and butter shades
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  const rand = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 120; i++) {
    const piece = document.createElement('i');
    piece.style.cssText = `
      left:${rand(0, 100)}vw; width:${rand(6, 11)}px; height:${rand(10, 16)}px;
      background:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]};
      --drift:${rand(-80, 80)}px; --spin:${rand(360, 1080)}deg;
      animation-duration:${rand(2.4, 4)}s; animation-delay:${rand(0, 0.8)}s;
      border-radius:${Math.random() < 0.3 ? '50%' : '2px'};`;
    layer.append(piece);
  }
  document.body.append(layer);
  if (layer.showPopover) { layer.popover = 'manual'; layer.showPopover(); }
  setTimeout(() => layer.remove(), 5000);
}
