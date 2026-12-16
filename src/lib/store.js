/*
  Where goals are saved: Firestore, under the signed-in person's account.

    users/{uid}                 settings: custom categories, theme, time zone
    users/{uid}/goals/{goalId}  one document per goal
    users/{uid}/letter/2027     the sealed letter (unreadable until Dec 31, 2027)
    people/{uid}                your public profile: username and photo
    usernames/{key}             one per username, saying whose it is (see people.js)

  Screens call the same small functions as before (getGoals, addGoal, ...).
  Reads come from a local copy that onSnapshot keeps up to date: Firestore
  calls it with the latest data whenever anything changes, even when the
  change was made on another device. Writes update the local copy straight
  away and sync to the server in the background (they also work offline).
*/
import {
  collection, doc, onSnapshot, setDoc, deleteDoc, writeBatch, arrayUnion, getDocsFromServer,
} from 'firebase/firestore';
import { db, usingEmulator } from './firebase.js';
import { letterDb } from './letterdb.js';
import { SAMPLE_GOALS, CATEGORIES } from './goals.js';

let uid = null;
let goals = [];
let profile = {};
let me = null;            // your public profile (people/{uid}), or null if none yet
let meKnown = false;      // the server has said whether you have one
let goalsLoaded = false;  // the server has answered at least once
let brandNew = false;     // ...and said: no goals at all (a new account)
let anySnapshot = false;  // we have goals to show (maybe from the offline copy)
let profileSeen = false;  // ...and the profile (needed to know if the letter is sealed)
let loadError = null;     // set if Firestore refused to send the goals
let unsubscribers = [];
let onChange = () => {};

const goalsCol = () => collection(db, 'users', uid, 'goals');
const goalDoc = (id) => doc(db, 'users', uid, 'goals', id);
const userDoc = () => doc(db, 'users', uid);

// Oldest first, so goals stay in the order they were added.
const byCreated = (a, b) => (a.createdAt || '').localeCompare(b.createdAt || '');

// Firestore refuses "undefined" values, so drop them before saving.
const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

function report(err) {
  console.error('Saving failed:', err);
}

// ---- Start / stop ------------------------------------------------------------

// Called after sign-in. changed() runs whenever the data changes.
export function startSync(userId, changed) {
  stopSync();
  uid = userId;
  onChange = changed;

  unsubscribers.push(onSnapshot(goalsCol(), (snap) => {
    goals = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byCreated);
    anySnapshot = true;
    // Only decide "this account has no goals" from the server's answer,
    // not from an empty offline copy.
    if (!goalsLoaded && !snap.metadata.fromCache) {
      goalsLoaded = true;
      if (goals.length === 0) brandNew = !firstTimeSetup();
    }
    loadError = null;
    onChange();
  }, (err) => {
    report(err);
    loadError = err;
    onChange();
  }));

  unsubscribers.push(onSnapshot(userDoc(), (snap) => {
    profile = snap.data() || {};
    profileSeen = true;
    onChange();
  }, (err) => {
    report(err);
    profileSeen = true; // don't wait forever; the rest of the app still works
    onChange();
  }));

  // includeMetadataChanges: also tell us when the server confirms what the
  // offline copy said (otherwise "no profile" from the copy is never confirmed).
  unsubscribers.push(onSnapshot(doc(db, 'people', uid), { includeMetadataChanges: true }, (snap) => {
    me = snap.exists() ? snap.data() : null;
    // "No profile" only counts once the server says so (an empty offline
    // copy on a new phone doesn't mean you have no username).
    if (me || !snap.metadata.fromCache) meKnown = true;
    onChange();
  }, report));

  // Remember the time zone, for sending check-in reminders at the right hour.
  setDoc(userDoc(), { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, { merge: true }).catch(report);
}

export function stopSync() {
  unsubscribers.forEach((stop) => stop());
  unsubscribers = [];
  uid = null;
  goals = [];
  profile = {};
  me = null;
  meKnown = false;
  goalsLoaded = false;
  brandNew = false;
  anySnapshot = false;
  profileSeen = false;
  loadError = null;
}

// A brand-new account: bring over goals made on this device before sign-in
// (step 3 saved them in localStorage), or sample goals when testing.
const OLD_KEY = 'thenwhat.v1';
function firstTimeSetup() {
  let local = null;
  try { local = JSON.parse(localStorage.getItem(OLD_KEY)); } catch { /* ignore */ }

  let toAdd = local?.goals || [];
  if (!toAdd.length && usingEmulator && new URLSearchParams(location.search).has('sample')) {
    toAdd = SAMPLE_GOALS.map((g) => ({ ...g, createdAt: '2026-12-01T00:00:00.000Z' }));
  }
  if (!toAdd.length) return false;

  // A batch saves several documents in one go: all of them, or none.
  const batch = writeBatch(db);
  for (const { id, ...goal } of toAdd) {
    batch.set(doc(goalsCol()), clean({ createdAt: new Date().toISOString(), ...goal }));
  }
  if (local?.customCategories?.length) {
    batch.set(userDoc(), { customCategories: arrayUnion(...local.customCategories) }, { merge: true });
  }
  batch.commit().then(() => localStorage.removeItem(OLD_KEY), report);
  return true;
}

// ---- Reading -----------------------------------------------------------------

export const isSignedIn = () => uid !== null;
// (Online, also wait to hear whether you have a username, so a new account
// goes straight to choosing one instead of flashing the home screen first.)
export const hasData = () => anySnapshot && profileSeen && (meKnown || !navigator.onLine);
// The server said this account has no goals (and none were brought over).
export const isBrandNew = () => brandNew && goals.length === 0;
export const getLoadError = () => loadError;
export const getGoals = () => goals;
export const getGoal = (id) => (id === DEMO_GOAL_ID ? demoGoal : goals.find((g) => g.id === id) || null);

// The "How it works" trailer shows a pretend goal ("Run a 10K") so it can
// show a goal's page and the Edit screen to someone with no goals yet.
// It only lives in memory: saving or deleting it does nothing.
export const DEMO_GOAL_ID = 'tour-demo';
let demoGoal = null;
export function setDemoGoal(goal) {
  demoGoal = goal ? { ...goal, id: DEMO_GOAL_ID } : null;
}
// The goals the home screen lists: yours, plus the pretend one while the
// trailer shows it. (Sharing and saving only ever use getGoals.)
export const getShownGoals = () => (demoGoal ? [...goals, demoGoal] : goals);
export const getCustomCategories = () => profile.customCategories || [];
export const getSavedTheme = () => profile.theme;
export const getSavedLang = () => profile.lang;
export const getUid = () => uid;
// Your public profile: { name, nameKey, photo?, joinedAt }, or null.
export const getMe = () => me;
// Signed in but no username yet: the app asks for one before anything else.
// (Automatic tests skip this unless they ask for it; see auth.js.)
export const needsUsername = () => meKnown && !me && !sessionStorage.getItem('thenwhat.testNoName');

// When the letter was sealed (an ISO date string), or undefined. Kept on the
// profile because the letter itself can't be read until it opens.
export const getLetterSealedAt = () => profile.letterSealedAt;

// Fetch the letter from the server. Only works once it has opened: before
// that the security rules refuse. Resolves to the text, or null if there is
// no letter. Uses the cache-free connection (see letterdb.js).
export async function readLetter() {
  const { db: ldb, doc: ldoc, getDoc } = await letterDb();
  const snap = await getDoc(ldoc(ldb, 'users', uid, 'letter', '2027'));
  return snap.exists() ? snap.data().text : null;
}

// ---- Writing -----------------------------------------------------------------

export function addGoal(goal) {
  const ref = doc(goalsCol()); // a new document with a random id
  const saved = clean({ createdAt: new Date().toISOString(), ...goal });
  goals = [...goals, { id: ref.id, ...saved }]; // show it right away
  setDoc(ref, saved).catch(report);
  rememberCategory(goal.category);
}

// Replaces the goal's fields (keeping its creation date), so if the kind
// changed, the old kind's fields don't linger.
export function updateGoal(id, changes) {
  if (id === DEMO_GOAL_ID) return;
  const old = getGoal(id);
  const saved = clean({ ...changes, createdAt: old?.createdAt || new Date().toISOString() });
  goals = goals.map((g) => (g.id === id ? { id, ...saved } : g));
  setDoc(goalDoc(id), saved).catch(report);
  rememberCategory(changes.category);
}

// Deleting your account, part 1: every goal, the sealed letter and the
// profile, in one batch (all of it, or none). The letter's security rule
// only allows deleting it in a batch that also deletes the profile.
// Needs a connection: it reads the goal list from the server, so none are missed.
export async function deleteAllData() {
  const goalsSnap = await getDocsFromServer(goalsCol());
  const batch = writeBatch(db);
  goalsSnap.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, 'users', uid, 'letter', '2027'));
  batch.delete(userDoc());
  // Your public page, and your username (so someone else can take it).
  batch.delete(doc(db, 'people', uid));
  if (me?.nameKey) batch.delete(doc(db, 'usernames', me.nameKey));
  // Stop listening first: otherwise the app would see "no language saved"
  // and write the profile straight back.
  const done = batch.commit();
  stopSync();
  await done;
}

export function deleteGoal(id) {
  if (id === DEMO_GOAL_ID) return;
  goals = goals.filter((g) => g.id !== id);
  deleteDoc(goalDoc(id)).catch(report);
}

export function saveTheme(theme) {
  profile = { ...profile, theme };
  setDoc(userDoc(), { theme }, { merge: true }).catch(report);
}

// Seal the letter: save it and mark the profile, in one batch (both or
// neither). Resolves once the server has accepted it, so the screen only
// says "sealed" when it really is. Rejects if it was already sealed.
// Uses the cache-free connection, so no copy of the letter stays on the phone.
export async function sealLetter(text) {
  const sealedAt = new Date().toISOString();
  const l = await letterDb();
  const batch = l.writeBatch(l.db);
  batch.set(l.doc(l.db, 'users', uid, 'letter', '2027'), { text, sealedAt });
  batch.set(l.doc(l.db, 'users', uid), { letterSealedAt: sealedAt }, { merge: true });
  await batch.commit();
  profile = { ...profile, letterSealedAt: sealedAt };
}

export function saveLang(lang) {
  profile = { ...profile, lang };
  setDoc(userDoc(), { lang }, { merge: true }).catch(report);
}

function rememberCategory(name) {
  if (name && !CATEGORIES[name] && !getCustomCategories().includes(name)) {
    // arrayUnion adds to the list on the server without overwriting it
    setDoc(userDoc(), { customCategories: arrayUnion(name) }, { merge: true }).catch(report);
  }
}
