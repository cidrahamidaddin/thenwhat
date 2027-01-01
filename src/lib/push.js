/*
  Phone notifications on this device ("web push").

  Turning them on (Settings):
   1. the phone asks "Allow notifications?" (only after you press a switch)
   2. the browser gives a "subscription": an address at Google, Apple or
      Mozilla that only our server can send to (VAPID_PUBLIC proves it's us)
   3. it's saved at users/{uid}/pushSubs/{id}, with which kinds you want
      (social: follows and requests; reminders) and your time zone
  The server (worker/, on Cloudflare) sends to it; the service worker
  (public/sw.js) shows the notification.

  Instant ones: after the app saves a notification for someone, it asks
  the server to send it (notifyServer below). The server checks the
  notification is really in the database first.

  Turning both off, or signing out, deletes this device's subscription,
  so a shared phone doesn't keep getting your notifications.

  iPhone: Safari only allows notifications for apps added to the Home
  Screen (iOS 16.4 and newer).
*/
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { auth, db, usingEmulator } from './firebase.js';
import { VAPID_PUBLIC, PUSH_SERVER } from './pushConfig.js';

const KEY = (uid) => `thenwhat.pushSub.${uid}`;
const server = () => (usingEmulator ? 'http://127.0.0.1:8787' : PUSH_SERVER);
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// 'ready' | 'blocked' (said no before) | 'install' (iPhone, not on the Home
// Screen yet) | 'unsupported' | 'soon' (the server isn't set up yet)
export function pushState() {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return isIos() && !installed() ? 'install' : 'unsupported';
  }
  if (!usingEmulator && (!VAPID_PUBLIC || !PUSH_SERVER)) return 'soon';
  if (Notification.permission === 'denied') return 'blocked';
  return 'ready';
}

// Which kinds are on for this device: { social, reminders }
export function pushChoices(uid) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY(uid)));
    if (saved && Notification.permission === 'granted') return { social: !!saved.social, reminders: !!saved.reminders };
  } catch { /* nothing saved */ }
  return { social: false, reminders: false };
}

const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const toB64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function subscription() {
  if (usingEmulator) {
    // No real push service in tests: a pretend subscription (tests can
    // give their own, to check what the server sends).
    if (window.__testPushSub) return window.__testPushSub;
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    return {
      endpoint: `http://127.0.0.1:9911/push/${Math.random().toString(36).slice(2)}`,
      p256dh: toB64u(await crypto.subtle.exportKey('raw', pair.publicKey)),
      auth: toB64u(crypto.getRandomValues(new Uint8Array(16))),
    };
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64u(VAPID_PUBLIC) }));
  const json = sub.toJSON();
  return { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth };
}

// The document id: a short fingerprint of the address, so the same device
// always lands on the same document.
async function idFor(endpoint) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(hash)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// When the server sends reminders to this device: 8pm here, as a minute of
// the day in UTC, plus 0-50 minutes (picked by the device's id) so not
// everyone is sent to in the same run.
function slotFor(id) {
  const eight = new Date();
  eight.setHours(20, 0, 0, 0);
  const utc = eight.getUTCHours() * 60 + eight.getUTCMinutes();
  const spread = (parseInt(id.slice(0, 4), 16) % 6) * 10;
  return Math.floor(((utc + spread) % 1440) / 10) * 10;
}

async function save(uid, sub, choices) {
  const id = await idFor(sub.endpoint);
  await setDoc(doc(db, 'users', uid, 'pushSubs', id), {
    endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth,
    social: choices.social, reminders: choices.reminders,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Riyadh',
    slot: slotFor(id),
    at: new Date().toISOString(),
  });
  localStorage.setItem(KEY(uid), JSON.stringify({ id, ...choices }));
}

// Turn a kind on or off for this device. Returns the new choices.
export async function setPush(uid, choices) {
  if (!choices.social && !choices.reminders) {
    await disablePush(uid);
    return choices;
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(permission === 'denied' ? 'blocked' : 'dismissed');
  await save(uid, await subscription(), choices);
  return choices;
}

export async function disablePush(uid) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY(uid))); } catch { /* none */ }
  localStorage.removeItem(KEY(uid));
  if (saved?.id) await deleteDoc(doc(db, 'users', uid, 'pushSubs', saved.id)).catch(() => {});
  if (!usingEmulator && 'serviceWorker' in navigator) {
    try { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); } catch { /* gone */ }
  }
}

// On each open: the browser can renew the address, and you may have moved
// time zone. If notifications are on, save them again as they are now.
export async function refreshPush(uid) {
  const choices = pushChoices(uid);
  if (pushState() !== 'ready' || (!choices.social && !choices.reminders)) return;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY(uid)));
    const sub = await subscription();
    const id = await idFor(sub.endpoint);
    if (saved?.id && saved.id !== id) await deleteDoc(doc(db, 'users', uid, 'pushSubs', saved.id)).catch(() => {});
    const current = await getDoc(doc(db, 'users', uid, 'pushSubs', id)).catch(() => null);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!current?.exists() || current.get('tz') !== tz || current.get('slot') !== slotFor(id)) await save(uid, sub, choices);
  } catch (err) {
    console.warn('Checking notifications failed:', err);
  }
}

// The admin page's "Send a notification to everyone" (the server checks it's
// the owner). send: false only counts who would get it.
export async function announce({ en, ar, open, send, to, phone }) {
  const token = await auth.currentUser.getIdToken();
  const res = await fetch(`${server()}/announce`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ en, ar, open, send, phone, ...(to ? { to } : {}) }),
  });
  if (!res.ok) throw new Error(`announce ${res.status}`);
  return res.json();
}

// Ask the server to send someone the notification we just saved for them.
// If it fails, they still see it in the app.
export async function notifyServer(to, type, goal) {
  const url = server();
  if (!url || !auth.currentUser) return;
  try {
    const token = await auth.currentUser.getIdToken();
    await fetch(`${url}/notify`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, type, ...(goal ? { goal } : {}) }),
      keepalive: true,
    });
  } catch { /* the bell still has it */ }
}
