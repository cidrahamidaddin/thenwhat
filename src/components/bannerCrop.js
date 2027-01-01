/*
  "Move and zoom": after choosing a banner photo, place it in the banner's
  2 : 1 frame before saving.

  How it works:
  - The photo is an <img> inside a frame with overflow: hidden. We keep
    three numbers: zoom, and the photo's top-left corner (ox, oy) in the
    frame, and draw it with a CSS transform.
  - Dragging (one finger or the mouse) changes ox/oy. Two fingers pinch to
    zoom; so do the slider and the mouse wheel. Zooming keeps the point
    between your fingers still.
  - clamp() stops the photo from being moved or shrunk so far that an empty
    edge would show.
  - "Use photo" cuts the same part of the real photo out onto a canvas.

  Returns a Promise: the JPEG as text, or null if cancelled.
*/
import { t } from '../lib/i18n.js';
import { encodeBanner } from '../lib/people.js';

export async function cropBanner(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw e; }

  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal crop-modal';
    dialog.setAttribute('aria-labelledby', 'crop-title');
    dialog.innerHTML = `<div class="crop-body">
      <h2 id="crop-title">${t('cropTitle')}</h2>
      <p class="meta">${t('cropHelp')}</p>
      <div class="crop-frame" dir="ltr" tabindex="0" aria-label="${t('cropTitle')}">
        <span class="crop-avatar" aria-hidden="true"></span>
      </div>
      <label class="crop-zoom"><span class="visually-hidden">${t('cropZoom')}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M8 11h6M20 20l-4.5-4.5"/></svg>
        <input type="range" min="1" max="4" step="0.01" value="1">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M8 11h6M11 8v6M20 20l-4.5-4.5"/></svg>
      </label>
      <div class="modal-actions">
        <button type="button" class="modal-btn crop-cancel">${t('cancel')}</button>
        <button type="button" class="modal-btn is-primary crop-use">${t('cropUse')}</button>
      </div></div>`;
    const frame = dialog.querySelector('.crop-frame');
    const slider = dialog.querySelector('input[type=range]');
    frame.prepend(img);
    img.className = 'crop-img';
    img.draggable = false;
    document.body.append(dialog);
    dialog.showModal();

    const iw = img.naturalWidth, ih = img.naturalHeight;
    let fw = frame.clientWidth, fh = frame.clientHeight;
    const base = () => Math.max(fw / iw, fh / ih); // smallest size that fills the frame
    let zoom = 1;
    let ox = (fw - iw * base()) / 2, oy = (fh - ih * base()) / 2; // start centred
    const scale = () => base() * zoom;

    function clamp() {
      const dw = iw * scale(), dh = ih * scale();
      ox = Math.min(0, Math.max(fw - dw, ox));
      oy = Math.min(0, Math.max(fh - dh, oy));
    }
    function draw() {
      clamp();
      img.style.width = `${iw * scale()}px`;
      img.style.transform = `translate(${ox}px, ${oy}px)`;
      slider.value = zoom;
    }
    // Zoom to z, keeping the point (px, py) of the frame where it is.
    function zoomTo(z, px = fw / 2, py = fh / 2) {
      z = Math.min(4, Math.max(1, z));
      const k = z / zoom;
      ox = px - (px - ox) * k;
      oy = py - (py - oy) * k;
      zoom = z;
      draw();
    }
    draw();

    // Fingers and mouse: one pointer drags, two pointers pinch.
    const pts = new Map();
    let last = null; // { x, y, dist } from the previous move
    const here = (e) => { const r = frame.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const summary = () => {
      const p = [...pts.values()];
      const x = p.reduce((s, q) => s + q.x, 0) / p.length;
      const y = p.reduce((s, q) => s + q.y, 0) / p.length;
      const dist = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
      return { x, y, dist };
    };
    frame.addEventListener('pointerdown', (e) => {
      frame.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, here(e));
      last = summary();
    });
    frame.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, here(e));
      const now = summary();
      ox += now.x - last.x;
      oy += now.y - last.y;
      if (pts.size > 1 && last.dist) zoomTo(zoom * (now.dist / last.dist), now.x, now.y);
      else draw();
      last = now;
    });
    const up = (e) => { pts.delete(e.pointerId); last = pts.size ? summary() : null; };
    frame.addEventListener('pointerup', up);
    frame.addEventListener('pointercancel', up);
    frame.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = here(e);
      zoomTo(zoom * Math.exp(-e.deltaY / 300), p.x, p.y);
    }, { passive: false });
    slider.addEventListener('input', () => zoomTo(Number(slider.value)));
    // Keyboard: arrow keys move, + and - zoom.
    frame.addEventListener('keydown', (e) => {
      const step = 12;
      const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      if (moves[e.key]) { ox += moves[e.key][0]; oy += moves[e.key][1]; draw(); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') zoomTo(zoom + 0.2);
      else if (e.key === '-') zoomTo(zoom - 0.2);
    });
    // If the window changes size (phone turned), keep the same part in view.
    const onResize = () => {
      const k = frame.clientWidth / fw;
      if (!k || k === 1) return;
      fw = frame.clientWidth; fh = frame.clientHeight; ox *= k; oy *= k; draw();
    };
    window.addEventListener('resize', onResize);

    let result = null;
    dialog.querySelector('.crop-cancel').addEventListener('click', () => dialog.close());
    dialog.querySelector('.crop-use').addEventListener('click', () => {
      const s = scale();
      result = encodeBanner(img, -ox / s, -oy / s, fw / s, fh / s);
      dialog.close();
    });
    dialog.addEventListener('close', () => {
      window.removeEventListener('resize', onResize);
      URL.revokeObjectURL(url);
      dialog.remove();
      resolve(result);
    });
  });
}
