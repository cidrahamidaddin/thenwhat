/*
  Where goals are saved: Firestore, under the signed-in person's account.

    users/{uid}                 settings: custom categories, theme, time zone
    users/{uid}/goals/{goalId}  one document per goal
    users/{uid}/letter/2027     the sealed letter (unreadable until Dec 31, 2027)
    people/{uid}                your public profile: username, photo, private?
    people/{uid}/goals/{id}     the goals on your page: a copy of your goals
                                without "why" and without hidden ones
    people/{uid}/requests/{f}   people asking to follow you
    users/{uid}/notifications   "X started following you", ...
    usernames/{key}             one per username, saying whose it is (see people.js)
    (following and followers: see social.js)

  Screens call the same small functions as before (getGoals, addGoal, ...).
  Reads come from a local copy that onSnapshot keeps up to date: Firestore
  calls it with the latest data whenever anything changes, even when the
  change was made on another device. Writes update the local copy straight
  away and sync to the server in the background (they also work offline).
*/
import {
  collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, deleteField, writeBatch, arrayUnion, getDocs, getDocsFromServer,
  query, orderBy, limit,
} from 'firebase/firestore';
import { db, auth, usingEmulator } from './firebase.js';
import { shrinkPhoto, bannerPhoto } from './people.js';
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
let pageCopy = null;      // the goals on your public page, as the server has them: id → text
let requests = [];        // people asking to follow you: [{ id, at }]
let notifications = [];   // newest first: [{ id, type, from, at, read, goal? }]
let stealCounts = new Map(); // your goal id → how many people stole it
let stolenCopies = new Set(); // "<their uid>/<their goal id>" for goals stolen from you
let following = [];       // ids of people you follow or asked to follow
let blocked = new Set();  // ids of people you blocked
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

  // includeMetadataChanges: also tell us when the server confirms the
  // offline copy (otherwise, with nothing new, goalsLoaded never turns true
  // and your public page never starts syncing).
  unsubscribers.push(onSnapshot(goalsCol(), { includeMetadataChanges: true }, (snap) => {
    goals = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byCreated);
    anySnapshot = true;
    // Only decide "this account has no goals" from the server's answer,
    // not from an empty offline copy.
    if (!goalsLoaded && !snap.metadata.fromCache) {
      goalsLoaded = true;
      if (goals.length === 0) brandNew = !firstTimeSetup();
    }
    loadError = null;
    if (!snap.metadata.fromCache) clearTestWeeks();
    syncPage();
    onChange();
  }, (err) => {
    report(err);
    loadError = err;
    onChange();
  }));

  // The copy of your goals on your public page. Once the server has told
  // us what's there, syncPage() keeps it matching your goals.
  unsubscribers.push(onSnapshot(collection(db, 'people', uid, 'goals'), { includeMetadataChanges: true }, (snap) => {
    if (pageCopy === null && snap.metadata.fromCache) return; // wait for the server
    pageCopy = new Map(snap.docs.map((d) => [d.id, stable(d.data())]));
    syncPage();
  }, report));

  unsubscribers.push(onSnapshot(collection(db, 'people', uid, 'requests'), (snap) => {
    requests = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.at.localeCompare(a.at));
    onChange();
  }, report));

  // Who stole your goals (only you can read these): count them per goal.
  unsubscribers.push(onSnapshot(collection(db, 'people', uid, 'steals'), (snap) => {
    stealCounts = new Map();
    stolenCopies = new Set();
    snap.forEach((d) => {
      const { goal, from, copy } = d.data();
      stealCounts.set(goal, (stealCounts.get(goal) || 0) + 1);
      stolenCopies.add(`${from}/${copy}`);
    });
    onChange();
  }, report));

  unsubscribers.push(onSnapshot(collection(db, 'users', uid, 'following'), (snap) => {
    following = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.at.localeCompare(a.at)).map((f) => f.id);
    onChange();
  }, report));

  unsubscribers.push(onSnapshot(collection(db, 'people', uid, 'blocked'), (snap) => {
    blocked = new Set(snap.docs.map((d) => d.id));
    onChange();
  }, report));

  unsubscribers.push(onSnapshot(query(collection(db, 'users', uid, 'notifications'), orderBy('at', 'desc'), limit(50)), (snap) => {
    notifications = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    onChange();
  }, report));

  unsubscribers.push(onSnapshot(userDoc(), (snap) => {
    profile = snap.data() || {};
    profileSeen = true;
    tryGooglePhoto();
    syncPage(); // sharing the weekly check may have changed on another device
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
    if (me && !snap.metadata.fromCache) syncGoalCount();
    if (me?.banner === 'custom') bannerPhoto(uid).catch(() => {}); // ready before you open your page
    tryGooglePhoto();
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
  pageCopy = null;
  requests = [];
  notifications = [];
  stealCounts = new Map();
  stolenCopies = new Set();
  photoTried = false;
  following = [];
  blocked = new Set();
}

// ---- Your Google photo ----------------------------------------------------------

// Once per account: if you have a username but no page photo, use your
// Google account's picture (shrunk like an uploaded one). profile.googlePhoto
// remembers it was done, so removing the photo later sticks. If the picture
// can't be fetched, it's tried again next time the app opens.
let photoTried = false;

// Your Google picture, shrunk like an uploaded one (a promise). Also used
// by the username step, to show it straight away.
export function googlePhoto() {
  const url = auth.currentUser?.photoURL;
  if (!url) return Promise.reject(new Error('no Google photo'));
  // Google's address ends in a size, like "=s96-c": ask for a bigger one.
  return fetch(url.replace(/=s\d+(-c)?$/, '=s256-c'))
    .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((blob) => shrinkPhoto(blob));
}

// The username step already offered the Google picture: don't add it
// again later (so removing it there sticks).
export const googlePhotoOffered = () => setDoc(userDoc(), { googlePhoto: true }, { merge: true }).catch(report);

function tryGooglePhoto() {
  if (photoTried || !me || !profileSeen || me.photo || profile.googlePhoto) return;
  photoTried = true;
  const markDone = () => setDoc(userDoc(), { googlePhoto: true }, { merge: true }).catch(report);
  if (!auth.currentUser?.photoURL) { markDone(); return; }
  googlePhoto()
    .then((photo) => {
      if (me?.photo) return null; // they picked one meanwhile
      const batch = writeBatch(db);
      batch.set(doc(db, 'people', uid), { photo }, { merge: true });
      batch.set(userDoc(), { googlePhoto: true }, { merge: true });
      return batch.commit();
    })
    .catch((err) => console.warn('Google photo not used:', err.message));
}

// ---- Your public page ---------------------------------------------------------

// What a goal looks like on your page: no "why" (it's private), and only
// the fields the security rules allow there.
const PAGE_FIELDS = ['title', 'kind', 'category', 'target', 'current', 'unit', 'steps', 'achieved', 'createdAt', 'completedAt'];
function pageVersion(goal) {
  return clean({ ...Object.fromEntries(PAGE_FIELDS.map((k) => [k, goal[k]])), week: sharedWeek(goal) });
}

// "Worked on it": the latest week answered Yes or A bit, for followers to
// see (and cheer). Never No. The week's note only if you ticked "Show to
// followers". Nothing at all if you turned sharing off in Settings.
//   week: { n: 3, a: 'yes', note: 'ran 3 km' }
function sharedWeek(goal) {
  if (profile.shareWeeks === false) return undefined;
  const worked = Object.entries(goal.weeks || {}).filter(([, a]) => a === 'yes' || a === 'bit').map(([n, a]) => [Number(n), a]);
  if (!worked.length) return undefined;
  const [n, a] = worked.sort((x, y) => y[0] - x[0])[0];
  const note = goal.weekNoteShare?.[n] ? goal.weekNotes?.[n] : undefined;
  return clean({ n, a, note });
}
export const sharesWeeks = () => profile.shareWeeks !== false;

// A note about each month (optional), on your private profile:
// monthNotes: { "0": "January was rough but I kept going" }
export const MONTH_NOTE_MAX = 200;
export const getMonthNotes = () => profile.monthNotes || {};
export function setMonthNote(m, text) {
  const note = (text || '').trim().slice(0, MONTH_NOTE_MAX);
  const monthNotes = { ...getMonthNotes() };
  if (note) monthNotes[m] = note; else delete monthNotes[m];
  profile = { ...profile, monthNotes };
  setDoc(userDoc(), { monthNotes: { [m]: note || deleteField() } }, { merge: true }).catch(report);
  onChange();
}
export function setShareWeeks(on) {
  profile = { ...profile, shareWeeks: on };
  setDoc(userDoc(), { shareWeeks: on }, { merge: true }).catch(report);
  syncPage();
}

// The same data always gives the same text (keys sorted), so we can tell
// whether the copy on the page is up to date by comparing two strings.
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

// "5 goals" on your profile counts every goal, hidden ones too, so your
// public profile keeps just that number (people/{uid}.goalCount). Only once
// both your goals and your profile have come from the server.
function syncGoalCount() {
  if (!goalsLoaded || !me) return;
  const n = goals.filter((g) => g.id !== DEMO_GOAL_ID).length;
  if (me.goalCount === n) return;
  me = { ...me, goalCount: n };
  setDoc(doc(db, 'people', uid), { goalCount: n }, { merge: true }).catch(report);
}

// Make the page match your goals: add or update the goals that should
// show, remove the rest. Runs whenever your goals or the page change.
// Only once the server has answered for both, so an empty offline copy
// never wipes your page.
function syncPage() {
  syncGoalCount();
  if (pageCopy === null || !goalsLoaded) return;
  const want = new Map(goals.filter((g) => !g.hidden).map((g) => [g.id, pageVersion(g)]));
  for (const [id, goal] of want) {
    const text = stable(goal);
    if (pageCopy.get(id) !== text) {
      pageCopy.set(id, text);
      setDoc(doc(db, 'people', uid, 'goals', id), goal).catch(report);
    }
  }
  for (const id of [...pageCopy.keys()]) {
    if (!want.has(id)) {
      pageCopy.delete(id);
      deleteDoc(doc(db, 'people', uid, 'goals', id)).catch(report);
      deleteCheers(id);
    }
  }
}

// Before launch: no week can be answered until Thursday Jan 7, 2027, so
// weekly answers, notes and cheers saved before then were tests. Clear
// them (once per visit). Not in emulator tests, which pretend the date.
const FIRST_ANSWER_DAY = new Date(2027, 0, 7);
let testWeeksCleared = false;
function clearTestWeeks() {
  if (testWeeksCleared || usingEmulator || new Date() >= FIRST_ANSWER_DAY) return;
  testWeeksCleared = true;
  const has = (m) => m && Object.keys(m).length > 0;
  goals = goals.map((g) => {
    if (g.id === DEMO_GOAL_ID) return g;
    deleteCheers(g.id);
    if (!has(g.weeks) && !has(g.weekNotes) && !has(g.weekNoteShare)) return g;
    updateDoc(goalDoc(g.id), { weeks: deleteField(), weekNotes: deleteField(), weekNoteShare: deleteField() }).catch(report);
    const { weeks, weekNotes, weekNoteShare, ...rest } = g;
    return rest;
  });
}

// Cheers on a goal that's no longer on your page.
function deleteCheers(goalId) {
  const owner = uid;
  getDocs(collection(db, 'people', owner, 'goals', goalId, 'cheers'))
    .then((snap) => snap.forEach((d) => deleteDoc(d.ref).catch(() => {})))
    .catch(() => {});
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
// Anything from someone you blocked is left out.
export const getRequests = () => requests.filter((r) => !blocked.has(r.id));
export const getNotifications = () => notifications.filter((n) => !blocked.has(n.from));
export const isBlocked = (id) => blocked.has(id);
export const getBlockedIds = () => [...blocked];
export const getStealCount = (goalId) => stealCounts.get(goalId) || 0;
// Is this goal on their page a copy of one they stole from you?
export const isStolenFromMe = (owner, goalId) => stolenCopies.has(`${owner}/${goalId}`);
export const getFollowing = () => following;
// The number on the bell: follow requests waiting, plus notifications not seen yet.
export const unseenCount = () => getRequests().length + getNotifications().filter((n) => !n.read).length;
// Signed in but no username yet: the app asks for one before anything else.
// (Automatic tests skip this unless they ask for it; see auth.js.)
export const needsUsername = () => meKnown && !me && !sessionStorage.getItem('thenwhat.testNoName');
// Has the server told us yet whether you have a username?
export const meIsKnown = () => meKnown;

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
  return ref.id;
}

// Replaces the goal's fields (keeping its creation date), so if the kind
// changed, the old kind's fields don't linger.
export function updateGoal(id, changes) {
  if (id === DEMO_GOAL_ID) return;
  const old = getGoal(id);
  // The weekly answers and notes aren't in the edit form, so keep them.
  const saved = clean({ weeks: old?.weeks, weekNotes: old?.weekNotes, weekNoteShare: old?.weekNoteShare, ...changes, createdAt: old?.createdAt || new Date().toISOString() });
  goals = goals.map((g) => (g.id === id ? { id, ...saved } : g));
  setDoc(goalDoc(id), saved).catch(report);
  rememberCategory(changes.category);
}

// Deleting your account, part 1: every goal, the sealed letter and the
// profile, in one batch (all of it, or none). The letter's security rule
// only allows deleting it in a batch that also deletes the profile.
// Needs a connection: it reads the goal list from the server, so none are missed.
export async function deleteAllData() {
  const fromServer = (...path) => getDocsFromServer(collection(db, ...path));
  const [goalsSnap, pageSnap, followersSnap, requestsSnap, notesSnap, followingSnap, stealsSnap, blockedSnap, pushSnap] = await Promise.all([
    getDocsFromServer(goalsCol()),
    fromServer('people', uid, 'goals'),
    fromServer('people', uid, 'followers'),
    fromServer('people', uid, 'requests'),
    fromServer('users', uid, 'notifications'),
    fromServer('users', uid, 'following'),
    fromServer('people', uid, 'steals'),
    fromServer('people', uid, 'blocked'),
    fromServer('users', uid, 'pushSubs'),
  ]);
  // The cheers on the goals on your page.
  const cheerSnaps = await Promise.all(pageSnap.docs.map((d) => fromServer('people', uid, 'goals', d.id, 'cheers')));
  const batch = writeBatch(db);
  for (const snap of [...cheerSnaps, goalsSnap, pageSnap, followersSnap, requestsSnap, notesSnap, followingSnap, stealsSnap, blockedSnap, pushSnap]) {
    snap.forEach((d) => batch.delete(d.ref));
  }
  // Stop following everyone you follow, and take back your requests.
  followingSnap.forEach((d) => {
    batch.delete(doc(db, 'people', d.id, 'followers', uid));
    batch.delete(doc(db, 'people', d.id, 'requests', uid));
  });
  batch.delete(doc(db, 'users', uid, 'letter', '2027'));
  batch.delete(doc(db, 'people', uid, 'banner', 'img'));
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

// Show or hide a goal on your public page (syncPage does the rest).
export function setGoalHidden(id, hidden) {
  const goal = getGoal(id);
  if (!goal || id === DEMO_GOAL_ID) return;
  const { id: _, ...rest } = goal;
  if (hidden) rest.hidden = true; else delete rest.hidden;
  updateGoal(id, rest);
}

// The weekly check (see weeks.js): save one goal's answer for week n.
// The answer is 'yes', 'bit' or 'no'. Only "weeks.<n>" changes on the
// server; the rest of the goal stays as it is.
export function setWeekAnswer(id, n, answer) {
  if (id === DEMO_GOAL_ID) return;
  goals = goals.map((g) => (g.id === id ? { ...g, weeks: { ...g.weeks, [n]: answer } } : g));
  updateDoc(goalDoc(id), { [`weeks.${n}`]: answer }).catch(report);
  onChange();
}

// A progress note for week n (one line). An empty note removes it.
// share: show it to followers with "worked on it".
export function setWeekNote(id, n, text, share = false) {
  if (id === DEMO_GOAL_ID) return;
  const shown = !!(text && share);
  goals = goals.map((g) => {
    if (g.id !== id) return g;
    const weekNotes = { ...g.weekNotes };
    const weekNoteShare = { ...g.weekNoteShare };
    if (text) weekNotes[n] = text; else delete weekNotes[n];
    if (shown) weekNoteShare[n] = true; else delete weekNoteShare[n];
    return { ...g, weekNotes, weekNoteShare };
  });
  updateDoc(goalDoc(id), {
    [`weekNotes.${n}`]: text || deleteField(),
    [`weekNoteShare.${n}`]: shown || deleteField(),
  }).catch(report);
  onChange();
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
