/*
  A profile picture: your photo, or if you haven't picked one, the first
  letter of your username on a colored circle. The color comes from the
  username, so it's always the same for the same person: teal, salmon or
  butter, like the jar.
*/
import { escapeHtml } from '../lib/html.js';

const COLORS = ['teal', 'salmon', 'butter'];
const personIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1.3-3.3 4-5 7-5s5.7 1.7 7 5"/></svg>`;

// A small number from the text, the same every time for the same text.
function hash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

// person: { name, nameKey, photo? } or null (no username yet).
// size: 'small' (lists), '' (account page) or 'big' (profile page).
export function avatar(person, size = '') {
  const cls = `avatar ${size}`;
  if (person?.photo) {
    return `<img class="${cls}" src="${escapeHtml(person.photo)}" alt="" width="96" height="96">`;
  }
  if (!person?.name) return `<span class="${cls} avatar-empty" aria-hidden="true">${personIcon}</span>`;
  const first = [...person.name][0].toUpperCase();
  const color = COLORS[hash(person.nameKey || person.name) % COLORS.length];
  return `<span class="${cls} avatar-${color}" aria-hidden="true">${escapeHtml(first)}</span>`;
}
