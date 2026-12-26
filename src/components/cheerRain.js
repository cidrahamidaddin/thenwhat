/*
  Opening a cheer (from the bell, or by tapping the phone notification)
  rains clapping hands over the goal for a couple of seconds.

  How the goal page knows: the bell's row (or the push server's link,
  "?cheer=<goal>") marks the goal in sessionStorage just before the page
  opens; the goal page takes the mark (so it plays once) and starts the
  rain. Only for that goal, and not at all if the phone is set to reduce
  motion.
*/
const KEY = 'thenwhat.cheerOpen';
export const CLAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 11.5 6 9a1.4 1.4 0 0 0-2 2l5.5 5.5a5 5 0 0 0 7 0l1-1a5 5 0 0 0 0-7L13 4a1.4 1.4 0 0 0-2 2l2 2"/><path d="M11 6 9.5 4.5a1.4 1.4 0 0 0-2 2L10 9"/><path d="M15 2.5 15.5 1M18.5 4l1.2-1M20 7.5l1.5-.3"/></svg>';

export function markCheerOpen(goalId) {
  try { sessionStorage.setItem(KEY, goalId); } catch { /* private mode */ }
}
export function takeCheerOpen(goalId) {
  try {
    if (sessionStorage.getItem(KEY) !== goalId) return false;
    sessionStorage.removeItem(KEY);
    return true;
  } catch { return false; }
}

const COLORS = ['#6AB0AF', '#F5A89A', '#F2D06B'];
export function rainClaps(count = 26) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'clap-rain';
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const drop = document.createElement('span');
    drop.className = 'clap-drop';
    // Three layers: the drop drifts down, its inner box sways side to
    // side, and the hands themselves clap (squeeze and spring back).
    drop.innerHTML = `<span class="clap-sway"><span class="clap-hands">${CLAP}</span></span>`;
    const size = 22 + Math.random() * 18;
    drop.style.cssText = `left:${Math.random() * 100}%; width:${size}px; height:${size}px; color:${COLORS[i % 3]};`
      + `--delay:${(Math.random() * 1.6).toFixed(2)}s; --d:${(4 + Math.random() * 1.5).toFixed(2)}s;`
      + `--sway:${(1.6 + Math.random()).toFixed(2)}s; --dx:${Math.round(14 + Math.random() * 18)}px;`
      + `--clap:${(0.42 + Math.random() * 0.16).toFixed(2)}s; --r:${Math.round(Math.random() * 30 - 15)}deg;`;
    box.appendChild(drop);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 7500);
}
