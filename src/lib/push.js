/*
  Phone notifications on this device ("push").

  Turning them on (Settings):
   1. the phone asks "Allow notifications?" (only after you press the switch)
   2. Firebase Cloud Messaging gives this device a token: an address that
      notifications can be sent to
   3. the token is saved at users/{uid}/pushTokens/{token}
  The server (functions/index.js) sends to every token saved there when
  someone follows you, asks to follow you, or steals a goal; the service
  worker (public/sw.js) shows it.

  Turning them off, or signing out, deletes this device's token, so a
  shared phone doesn't keep getting your notifications.

  iPhone: Safari only allows notifications for apps added to the Home
  Screen (iOS 16.4 and newer).
*/
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { app, db, usingEmulator } from './firebase.js';

const KEY = (uid) => `thenwhat.pushToken.${uid}`;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// 'on' | 'off' | 'blocked' (said no before) | 'install' (iPhone, not on the
// Home Screen yet) | 'unsupported'
export function pushState(uid) {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return isIos() && !installed() ? 'install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'blocked';
  return localStorage.getItem(KEY(uid)) && Notification.permission === 'granted' ? 'on' : 'off';
}

// Firebase's messaging code is only loaded when it's needed.
async function messaging() {
  const m = await import('firebase/messaging');
  if (!(await m.isSupported())) throw new Error('unsupported');
  return { m, messaging: m.getMessaging(app) };
}

export async function enablePush(uid) {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  let token;
  if (usingEmulator) {
    token = `test-${Math.random().toString(36).slice(2)}`; // no real phone in tests
  } else {
    const { m, messaging: msg } = await messaging();
    const reg = await navigator.serviceWorker.ready; // our own service worker shows them
    token = await m.getToken(msg, { serviceWorkerRegistration: reg });
  }
  await setDoc(doc(db, 'users', uid, 'pushTokens', token), { at: new Date().toISOString() });
  localStorage.setItem(KEY(uid), token);
  return 'on';
}

export async function disablePush(uid) {
  const token = localStorage.getItem(KEY(uid));
  if (!token) return;
  localStorage.removeItem(KEY(uid));
  await deleteDoc(doc(db, 'users', uid, 'pushTokens', token)).catch(() => {});
  if (!usingEmulator) {
    try { const { m, messaging: msg } = await messaging(); await m.deleteToken(msg); } catch { /* already gone */ }
  }
}

// The token can change (the browser renews it now and then): on each open,
// if notifications are on, make sure the current one is the one saved.
export async function refreshPush(uid) {
  if (usingEmulator || pushState(uid) !== 'on') return;
  try {
    const { m, messaging: msg } = await messaging();
    const reg = await navigator.serviceWorker.ready;
    const token = await m.getToken(msg, { serviceWorkerRegistration: reg });
    const old = localStorage.getItem(KEY(uid));
    if (token && token !== old) {
      await setDoc(doc(db, 'users', uid, 'pushTokens', token), { at: new Date().toISOString() });
      if (old) await deleteDoc(doc(db, 'users', uid, 'pushTokens', old)).catch(() => {});
      localStorage.setItem(KEY(uid), token);
    }
  } catch (err) {
    console.warn('Checking notifications failed:', err);
  }
}
