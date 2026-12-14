/*
  Letter to future me (#/letter).

  Four states:
    A  not sealed, before Dec 31 2027  write the letter, then seal it
    B  sealed, before Dec 31 2027      a closed envelope and a countdown
    C  sealed, from Dec 31 2027        open the envelope, read the letter
    D  not sealed, from Dec 31 2027    "you didn't write a letter this year"

  While writing, the draft is saved on this device only (localStorage), so
  nothing unfinished goes to the server. Sealing sends it to your account,
  where the security rules refuse to give it back before it opens.
*/
import { YEAR, daysBetween, countdownText, formatMonthDay } from '../lib/dates.js';
import { getUid, getLetterSealedAt, sealLetter, readLetter } from '../lib/store.js';
import { escapeHtml } from '../lib/html.js';
import { confirmDialog } from '../components/dialog.js';

const MAX_LENGTH = 10000;
const OPENS = new Date(YEAR, 11, 31); // December 31, 2027, local time

const back = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`;

const draftKey = () => `thenwhat.letterDraft.${getUid()}`;
const isOpen = (today) => daysBetween(today, OPENS) <= 0;

function formatFull(date) {
  return `${formatMonthDay(date)}, ${date.getFullYear()}`;
}

// A closed envelope with a wax seal. Drawn in SVG like the jar.
const envelope = `
<svg class="envelope" viewBox="0 0 200 130" aria-hidden="true">
  <rect class="env-body" x="4" y="4" width="192" height="122" rx="6"/>
  <path class="env-fold" d="M8,123 L84,62 M192,123 L116,62"/>
  <path class="env-flap" d="M4,10 Q4,4 10,4 L190,4 Q196,4 196,10 L104,76 Q100,79 96,76 Z"/>
  <circle class="seal-drip" cx="100" cy="74" r="19"/>
  <circle class="seal" cx="100" cy="74" r="16"/>
  <circle class="seal-ring" cx="100" cy="74" r="11.5"/>
  <text class="seal-text" x="100" y="77.5" text-anchor="middle">${YEAR}</text>
</svg>`;

function shell(content, extraClass = '') {
  return `
  <div class="screen letter-screen ${extraClass}">
    <header class="app-bar">
      <a class="icon-btn" href="#/menu" aria-label="Back to account">${back}</a>
      <h1>Letter to future me</h1>
      <span class="app-bar-spacer"></span>
    </header>
    ${content}
  </div>`;
}

// ---- A: writing ------------------------------------------------------------------
function writingView() {
  const draft = localStorage.getItem(draftKey()) || '';
  return shell(`
    <section class="paper">
      <p class="paper-head">To be opened December 31, ${YEAR}</p>
      <label class="visually-hidden" for="letter-text">Your letter</label>
      <textarea id="letter-text" class="paper-lines" dir="auto" maxlength="${MAX_LENGTH}"
        placeholder="Dear me,">${escapeHtml(draft)}</textarea>
      <p class="paper-foot"><span class="draft-status">Draft saved on this device</span>
        <span class="char-count"></span></p>
    </section>
    <p class="letter-help">Once sealed, you can't read or change it until December 31, ${YEAR}.</p>
    <p class="error seal-error" role="alert" hidden></p>
    <button type="button" class="btn-primary btn-seal">Seal letter</button>`);
}

function mountWriting(root) {
  const box = root.querySelector('#letter-text');
  const count = root.querySelector('.char-count');
  const status = root.querySelector('.draft-status');
  const error = root.querySelector('.seal-error');
  const button = root.querySelector('.btn-seal');

  const update = () => {
    const left = MAX_LENGTH - box.value.length;
    count.textContent = left < 500 ? `${left} characters left` : '';
    status.hidden = box.value.trim() === '';
  };
  update();

  // Save the draft as you type.
  box.addEventListener('input', () => {
    localStorage.setItem(draftKey(), box.value);
    error.hidden = true;
    update();
  });

  button.addEventListener('click', async () => {
    const text = box.value.trim();
    if (!text) {
      error.textContent = 'Write something first.';
      error.hidden = false;
      box.focus();
      return;
    }
    if (!navigator.onLine) {
      error.textContent = "You're offline. Connect to the internet to seal your letter. Your draft is saved.";
      error.hidden = false;
      return;
    }
    const ok = await confirmDialog({
      title: 'Seal your letter?',
      message: `You won't be able to read or change it until December 31, ${YEAR}.`,
      confirmLabel: 'Seal letter',
    });
    if (!ok) return;

    button.disabled = true;
    button.textContent = 'Sealing...';
    try {
      await sealLetter(text);
      localStorage.removeItem(draftKey());
      render(root); // now shows the envelope
    } catch (err) {
      console.error('Sealing failed:', err);
      error.textContent = err?.code === 'permission-denied'
        ? 'This letter is already sealed.'
        : "Couldn't seal your letter. Check your connection and try again. Your draft is saved.";
      error.hidden = false;
      button.disabled = false;
      button.textContent = 'Seal letter';
    }
  });
}

// ---- B: sealed, waiting -------------------------------------------------------
function sealedView(today, sealedAt) {
  return shell(`
    <section class="envelope-card">
      ${envelope}
      <p class="envelope-title">Sealed</p>
      <p class="envelope-meta">Sealed on ${formatFull(new Date(sealedAt))}</p>
      <p class="envelope-meta">Opens December 31, ${YEAR} · ${countdownText(today, OPENS)}</p>
    </section>`);
}

// ---- C: open it ------------------------------------------------------------------
function openableView(sealedAt) {
  return shell(`
    <section class="envelope-card">
      ${envelope}
      <p class="envelope-title">From you, ${formatFull(new Date(sealedAt))}</p>
      <p class="error open-error" role="alert" hidden></p>
      <button type="button" class="btn-primary btn-open">Open letter</button>
    </section>`);
}

function mountOpenable(root) {
  const sealedAt = getLetterSealedAt();
  const button = root.querySelector('.btn-open');
  const error = root.querySelector('.open-error');
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Opening...';
    try {
      const text = await readLetter();
      root.innerHTML = readingView(text, sealedAt);
    } catch (err) {
      console.error('Opening failed:', err);
      error.textContent = "Couldn't open your letter. Check your connection and try again.";
      error.hidden = false;
      button.disabled = false;
      button.textContent = 'Open letter';
    }
  });
}

function readingView(text, sealedAt) {
  return shell(`
    <section class="paper paper-read">
      <p class="paper-head">Written ${formatFull(new Date(sealedAt))}</p>
      <div class="paper-lines paper-text" dir="auto">${escapeHtml(text || '')}</div>
    </section>`);
}

// ---- D: no letter ------------------------------------------------------------------
const noLetterView = () => shell(`
  <section class="paper paper-empty">
    <p class="paper-head">December 31, ${YEAR}</p>
    <p class="paper-note">You didn't write a letter this year.</p>
  </section>`);

// ---- Choosing the state --------------------------------------------------------
let currentToday = new Date();

function pick(today) {
  const sealedAt = getLetterSealedAt();
  if (!isOpen(today)) {
    return sealedAt ? { html: sealedView(today, sealedAt) } : { html: writingView(), mount: mountWriting };
  }
  return sealedAt ? { html: openableView(sealedAt), mount: mountOpenable } : { html: noLetterView() };
}

function render(root) {
  const { html, mount } = pick(currentToday);
  root.innerHTML = html;
  mount?.(root);
}

export function letterRoute(today) {
  currentToday = today;
  const { html } = pick(today);
  return { html, mount: (root) => pick(today).mount?.(root) };
}
