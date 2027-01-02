/*
  #/admin: a page only for the app's owner (ADMIN_UID). How many people have
  made a profile, how that grew day by day, and their usernames (never
  emails: those aren't in the database's public part at all).

  It reads people/, the public profiles (username, photo, join date, private
  or not), which any signed-in account may already list (that's how search
  works), so the security rules don't change. Accounts that signed in but
  never chose a username have no profile and aren't counted.
  English only: nobody else ever sees it.
*/
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase.js';
import { getUid } from '../lib/store.js';
import { appHeader, pageHeading } from '../components/header.js';
import { avatar } from '../components/avatar.js';
import { escapeHtml } from '../lib/html.js';
import { announce } from '../lib/push.js';
import { confirmDialog } from '../components/dialog.js';

export const ADMIN_UID = 'G3HSL4eQ1zeY4RkIRsQrfqRcCwk2';
export const isAdmin = () => getUid() === ADMIN_UID;

const DAY = 864e5;
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const short = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const when = (d) => d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function renderAdmin() {
  return `
  ${appHeader({ title: 'Sign-ups', back: '#/menu' })}
  <div class="screen admin-screen">
    ${pageHeading('Sign-ups')}
    <p class="meta admin-loading">Loading…</p>
  </div>`;
}

export async function mountAdmin(root) {
  const box = root.querySelector('.admin-screen');
  let people;
  try {
    const snap = await getDocs(collection(db, 'people'));
    people = snap.docs.map((d) => ({ uid: d.id, ...d.data(), at: new Date(d.data().joinedAt || 0) }));
  } catch {
    box.querySelector('.admin-loading').textContent = "Couldn't load. Check your connection and try again.";
    return;
  }
  if (!root.isConnected) return;
  people.sort((a, b) => b.at - a.at); // newest first

  // Day by day, from the first sign-up to today.
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const first = new Date(Math.min(...people.map((p) => p.at), today)); first.setHours(0, 0, 0, 0);
  const perDay = new Map();
  for (const p of people) perDay.set(dayKey(p.at), (perDay.get(dayKey(p.at)) || 0) + 1);
  const days = [];
  let total = 0;
  for (let d = new Date(first); d <= today; d = new Date(d.getTime() + DAY)) {
    const n = perDay.get(dayKey(d)) || 0;
    total += n;
    days.push({ d, n, total });
  }
  const newToday = days.at(-1).n;
  const week = days.slice(-7).reduce((s, x) => s + x.n, 0);

  box.innerHTML = `
    ${pageHeading('Sign-ups')}
    <div class="admin-tiles">
      <div class="card admin-tile"><span class="admin-num">${people.length}</span><span class="meta">profiles</span></div>
      <div class="card admin-tile"><span class="admin-num">${newToday}</span><span class="meta">new today</span></div>
      <div class="card admin-tile"><span class="admin-num">${week}</span><span class="meta">last 7 days</span></div>
    </div>
    <section class="card admin-chart">
      <h2 class="admin-h">Profiles over time</h2>
      ${chart(days)}
    </section>
    <h2 class="section-title">Everyone (${people.length})</h2>
    <div class="card admin-list">
      ${people.map((p) => `
        <a class="admin-row" href="#/u/${encodeURIComponent(p.uid)}">
          ${avatar(p, 'small')}
          <span class="admin-name"><bdi>${escapeHtml(p.name || '?')}</bdi>${p.private ? ' <span class="meta">· private</span>' : ''}</span>
          <span class="meta admin-when">${when(p.at)}</span>
        </a>`).join('')}
    </div>
    <p class="meta">Accounts that signed in but haven't chosen a username yet aren't counted: they have no profile.</p>
    <h2 class="section-title">Reports</h2>
    <div class="admin-reports"><p class="meta">Loading…</p></div>
    <h2 class="section-title">Send a notification to everyone</h2>
    <form class="card admin-news goal-form" novalidate>
      <p class="meta">Shows on everyone's notifications page in the app, in their language, and on the phones of people who turned notifications on. Keep it short: phones cut long ones.</p>
      <label class="field"><span class="label">English</span>
        <textarea name="en" rows="2" maxlength="140" dir="ltr" placeholder="What's new?"></textarea></label>
      <label class="field"><span class="label">Arabic</span>
        <textarea name="ar" rows="2" maxlength="140" dir="rtl" placeholder="إيش الجديد؟"></textarea></label>
      <label class="field"><span class="label">Tapping it opens</span>
        <select name="open"><option value="home">Home</option><option value="banner">The banner choices</option><option value="link">A link…</option></select></label>
      <label class="field admin-link" hidden><span class="label">Link</span>
        <input name="link" type="url" inputmode="url" dir="ltr" autocomplete="off" placeholder="https://thenwhat.web.app/#/…"></label>
      <p class="meta admin-link" hidden>A link to a page of the app (copy it from the address bar) opens in the app. Any other link opens in the browser.</p>
      <label class="admin-radio"><input type="checkbox" name="phone" checked> Also as a phone notification</label>
      <fieldset class="admin-who"><legend class="label">Send to</legend>
        <label class="admin-radio"><input type="radio" name="who" value="all" checked> Everyone</label>
        <label class="admin-radio"><input type="radio" name="who" value="some"> Choose people</label>
      </fieldset>
      <div class="admin-pick" hidden></div>
      <button class="btn-primary" type="submit">Send…</button>
      <p class="meta admin-news-status" role="status"></p>
    </form>`;
  wireChart(box.querySelector('.admin-chart'), days);
  wireNews(box.querySelector('.admin-news'), people);
  showReports(box.querySelector('.admin-reports'), people);
}

// Reports (reports/{from}_{target}), newest first: who reported whom, the
// reason they picked and what they wrote. Tap the name to open their page.
const REASONS = { spam: 'Spam', harassment: 'Harassment', inappropriate: 'Inappropriate', hate: 'Hate', other: 'Other' };
async function showReports(box, people) {
  let reports;
  try {
    reports = (await getDocs(collection(db, 'reports'))).docs.map((d) => d.data());
  } catch {
    box.innerHTML = "<p class=\"meta\">Couldn't load the reports.</p>";
    return;
  }
  reports.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const who = (uid) => {
    const p = people.find((x) => x.uid === uid);
    return p ? `<a href="#/u/${encodeURIComponent(uid)}"><bdi>${escapeHtml(p.name || '?')}</bdi></a>` : '<span class="meta">a deleted account</span>';
  };
  box.innerHTML = reports.length ? `<ul class="card admin-report-list">${reports.map((r) => `
    <li class="admin-report">
      <p>${who(r.from)} reported ${who(r.target)} <span class="meta">· ${escapeHtml(REASONS[r.reason] || r.reason || '')} · ${when(new Date(r.at))}</span></p>
      <p class="admin-report-text" dir="auto">${escapeHtml(r.details || '')}</p>
    </li>`).join('')}</ul>` : '<p class="meta">No reports.</p>';
}

// Count first, ask, then send. The button stays off while it works, so one
// tap can't send twice.
function wireNews(form, people) {
  const status = form.querySelector('.admin-news-status');
  const btn = form.querySelector('button[type=submit]');
  const pick = form.querySelector('.admin-pick');
  form.open.addEventListener('change', () => form.querySelectorAll('.admin-link').forEach((el) => { el.hidden = form.open.value !== 'link'; }));
  // "Choose people": everyone with a username, a checkbox each. The server
  // says who has phone notifications on (only it can see that): marked "phone".
  form.querySelectorAll('input[name=who]').forEach((r) => r.addEventListener('change', async () => {
    pick.hidden = form.who.value !== 'some';
    if (pick.hidden || pick.dataset.loaded) return;
    pick.innerHTML = '<p class="meta">Loading…</p>';
    try {
      const { uids } = await announce({ en: 'x', ar: 'x', open: 'home', send: false });
      const list = [...people].sort((a, b) => (uids.includes(b.uid) - uids.includes(a.uid)) || (a.name || '').localeCompare(b.name || ''));
      pick.innerHTML = `
        <button type="button" class="link-btn admin-pick-all">Select all</button>
        ${list.map((p) => `<label class="admin-pick-row"><input type="checkbox" value="${escapeHtml(p.uid)}">
          ${avatar(p, 'small')}<bdi>${escapeHtml(p.name || '?')}</bdi>${uids.includes(p.uid) ? ' <span class="meta">· phone</span>' : ''}</label>`).join('')}`;
      pick.dataset.loaded = '1';
      pick.querySelector('.admin-pick-all')?.addEventListener('click', () => {
        const boxes = [...pick.querySelectorAll('input')];
        const on = !boxes.every((b) => b.checked);
        boxes.forEach((b) => { b.checked = on; });
      });
    } catch {
      pick.innerHTML = "<p class=\"meta\">Couldn't load. Check your connection and try again.</p>";
    }
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const link = form.link.value.trim();
    const msg = { en: form.en.value.trim(), ar: form.ar.value.trim(), open: form.open.value === 'link' ? link : form.open.value, phone: form.phone.checked };
    if (form.open.value === 'link' && !/^https:\/\/\S+$/.test(link)) { status.textContent = 'Paste a full link, starting with https://'; return; }
    if (!msg.en || !msg.ar) { status.textContent = 'Write both the English and the Arabic.'; return; }
    if (form.who.value === 'some') {
      msg.to = [...pick.querySelectorAll('input:checked')].map((b) => b.value);
      if (!msg.to.length) { status.textContent = 'Choose at least one person.'; return; }
    }
    btn.disabled = true;
    status.textContent = 'Counting…';
    try {
      const { people, devices } = await announce({ ...msg, send: false });
      status.textContent = '';
      const phones = msg.phone ? devices : 0;
      const ok = await confirmDialog({
        title: `Send to ${people} ${people === 1 ? 'person' : 'people'}?`,
        message: `In the app for all of them${phones ? `, and on ${phones} ${phones === 1 ? 'phone' : 'phones'}` : ', not on phones'}. English: “${msg.en}”`,
        confirmLabel: 'Send',
      });
      if (!ok) return;
      status.textContent = 'Sending…';
      const res = await announce({ ...msg, send: true });
      status.textContent = `Sent to ${res.people} ${res.people === 1 ? 'person' : 'people'}${res.devices ? ` (${res.devices} on phones)` : ''}.`;
    } catch (err) {
      console.error(err);
      status.textContent = "Couldn't send. Check your connection and try again.";
    } finally {
      btn.disabled = false;
    }
  });
}

// A line of the running total, one point per day, with a hover readout.
const W = 600, H = 200, PAD = { l: 8, r: 8, t: 16, b: 26 };
function geometry(days) {
  const max = Math.max(1, days.at(-1).total);
  const x = (i) => PAD.l + (days.length === 1 ? (W - PAD.l - PAD.r) / 2 : (i * (W - PAD.l - PAD.r)) / (days.length - 1));
  const y = (v) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  return { x, y, max };
}
function chart(days) {
  const { x, y } = geometry(days);
  const pts = days.map((d, i) => `${x(i).toFixed(1)},${y(d.total).toFixed(1)}`);
  const base = H - PAD.b;
  return `
  <div class="admin-plot">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img"
      aria-label="Profiles over time: from ${days[0].total} on ${short(days[0].d)} to ${days.at(-1).total} today">
      <line class="admin-base" x1="${PAD.l}" x2="${W - PAD.r}" y1="${base}" y2="${base}"/>
      <polygon class="admin-area" points="${x(0)},${base} ${pts.join(' ')} ${x(days.length - 1)},${base}"/>
      <polyline class="admin-line" points="${pts.join(' ')}"/>
      <line class="admin-cross" y1="${PAD.t}" y2="${base}" hidden/>
    </svg>
    <span class="admin-dot" hidden></span>
    <span class="admin-tip" hidden></span>
    <span class="meta admin-axis" style="left:0">${short(days[0].d)}</span>
    <span class="meta admin-axis" style="right:0">Today</span>
  </div>`;
}
function wireChart(card, days) {
  const plot = card.querySelector('.admin-plot');
  const svg = plot.querySelector('svg');
  const cross = svg.querySelector('.admin-cross');
  const dot = plot.querySelector('.admin-dot');
  const tip = plot.querySelector('.admin-tip');
  const { x, y } = geometry(days);
  const show = (i) => {
    const d = days[i];
    const r = svg.getBoundingClientRect();
    const px = (x(i) / W) * r.width, py = (y(d.total) / H) * r.height;
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.hidden = false;
    dot.style.left = px + 'px'; dot.style.top = py + 'px'; dot.hidden = false;
    tip.textContent = `${short(d.d)} · ${d.total} total${d.n ? ` (+${d.n})` : ''}`;
    tip.hidden = false;
    tip.style.left = Math.min(Math.max(px, 70), r.width - 70) + 'px';
  };
  const pick = (e) => {
    const r = svg.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    days.forEach((_, i) => { if (Math.abs(x(i) - fx) < Math.abs(x(best) - fx)) best = i; });
    show(best);
  };
  plot.addEventListener('pointermove', pick);
  plot.addEventListener('pointerdown', pick);
  plot.addEventListener('pointerleave', () => show(days.length - 1));
  show(days.length - 1); // start on today
}
