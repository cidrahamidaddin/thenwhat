/*
  Finding people, following them, and the notifications that come with it.

    people/{uid}/goals/{id}       the goals shown on their page (store.js keeps it)
    people/{uid}/followers/{f}    f follows uid
    people/{uid}/requests/{f}     f asked to follow uid (private accounts)
    users/{uid}/following/{t}     uid follows (or asked to follow) t: kept so
                                  deleting an account can undo its follows
    people/{uid}/steals/{goal_from}  from stole uid's goal (only uid sees these)
    users/{uid}/notifications/{id}
                                  "follow_<from>", "accepted_<from>" or
                                  "stole_<goal>_<from>"

  Following a public account: you add yourself to their followers.
  Following a private one: you add a request; they accept (which moves you
  from requests to followers, in one batch) or decline (deletes it).
  The security rules check every step (firestore.rules).
*/
import { notifyServer } from './push.js';
import {
  collection, doc, getDoc, getDocs, query, where, orderBy, limit, writeBatch, setDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase.js';
import { keyOf } from './username.js';

const now = () => new Date().toISOString();
const followerDoc = (target, fid) => doc(db, 'people', target, 'followers', fid);
const requestDoc = (target, fid) => doc(db, 'people', target, 'requests', fid);
const followingDoc = (me, target) => doc(db, 'users', me, 'following', target);
const blockedDoc = (owner, bid) => doc(db, 'people', owner, 'blocked', bid);

// ---- People --------------------------------------------------------------

// Profiles we've already fetched, so lists don't ask the server again.
// uid → profile, or null if the account no longer exists.
const people = new Map();

export const knownPerson = (uid) => people.get(uid);

export async function getPerson(uid) {
  const snap = await getDoc(doc(db, 'people', uid));
  const person = snap.exists() ? { uid, ...snap.data() } : null;
  people.set(uid, person);
  return person;
}

// Fetch the profiles we don't have yet (for the notifications list).
export async function loadPeople(uids) {
  const missing = [...new Set(uids)].filter((u) => !people.has(u));
  await Promise.all(missing.map((u) => getPerson(u).catch(() => null)));
  return missing.length > 0;
}

// Usernames that start with what was typed. Firestore can't search inside
// text, but it can find a range: everything from "sa" up to "sa" followed
// by the highest character there is, which is every key starting with "sa".
export async function searchPeople(text) {
  const key = keyOf(text);
  if (!key) return [];
  const q = query(collection(db, 'people'),
    where('nameKey', '>=', key), where('nameKey', '<', key + ''),
    orderBy('nameKey'), limit(20));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const person = { uid: d.id, ...d.data() };
    people.set(d.id, person);
    return person;
  });
}

// The goals on someone's page, oldest first. Rejects with code
// 'permission-denied' when the account is private and you don't follow it.
export async function getPageGoals(uid) {
  const snap = await getDocs(collection(db, 'people', uid, 'goals'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

// ---- Following -----------------------------------------------------------

// 'following', 'requested', 'none', or 'blockedYou' (they blocked you).
export async function relationTo(me, target) {
  const [f, r, b] = await Promise.all([getDoc(followerDoc(target, me)), getDoc(requestDoc(target, me)),
    getDoc(blockedDoc(target, me))]);
  if (b.exists()) return 'blockedYou';
  if (f.exists()) return 'following';
  return r.exists() ? 'requested' : 'none';
}

// Follow (public account) or ask to follow (private). Returns the new relation.
export async function follow(me, target, isPrivate) {
  const batch = writeBatch(db);
  batch.set(isPrivate ? requestDoc(target, me) : followerDoc(target, me), isPrivate ? { at: now() } : { since: now() });
  batch.set(followingDoc(me, target), { at: now() });
  await batch.commit();
  // Tell them. Following again after unfollowing tells them again, but
  // at most once a day (the rules refuse more), so it's fine if this fails.
  if (!isPrivate) notify(target, 'follow', me);
  else notifyServer(target, 'request'); // a phone notification, if they have them on
  return isPrivate ? 'requested' : 'following';
}

// Unfollow, or take back a request.
export async function unfollow(me, target) {
  const batch = writeBatch(db);
  batch.delete(followerDoc(target, me));
  batch.delete(requestDoc(target, me));
  batch.delete(followingDoc(me, target));
  await batch.commit();
}

// Someone asked to follow you: let them in (and tell them), or not.
export async function accept(me, fid) {
  const batch = writeBatch(db);
  batch.set(followerDoc(me, fid), { since: now() });
  batch.delete(requestDoc(me, fid));
  await batch.commit();
  notify(fid, 'accepted', me);
  // And for you: "X started following you" (already seen, so no badge).
  setDoc(doc(db, 'users', me, 'notifications', `follow_${fid}`), { type: 'follow', from: fid, at: now(), read: true })
    .catch((err) => console.error('Noting the new follower failed:', err));
}

export async function decline(me, fid) {
  const batch = writeBatch(db);
  batch.delete(requestDoc(me, fid));
  await batch.commit();
}

// ---- Cheers ("worked on it") ------------------------------------------------
// A friend's goal, for the week they worked on it. Cheering notifies them
// (once a day at most per goal, by the rules).
const cheerDoc = (owner, goalId, n, from) => doc(db, 'people', owner, 'goals', goalId, 'cheers', `${n}_${from}`);
export async function cheer(me, owner, goalId, n) {
  await setDoc(cheerDoc(owner, goalId, n, me), { from: me, n, at: now() });
  notify(owner, 'cheer', me, goalId, n);
}
export const uncheer = (me, owner, goalId, n) => deleteDoc(cheerDoc(owner, goalId, n, me));

// The cheers on one of your goals: [{ from, n }]
export async function cheersOn(owner, goalId) {
  const snap = await getDocs(collection(db, 'people', owner, 'goals', goalId, 'cheers'));
  return snap.docs.map((d) => d.data());
}

// Friends' latest weeks: for each person you follow, the goals on their
// page worked on this week or last week, with the cheers on them.
// Returns [{ person, goal, week, cheers, cheered }], newest week first.
export async function friendsWeeks(me, followingIds, weeks) {
  const lists = await Promise.all(followingIds.slice(0, 40).map(async (pid) => {
    try {
      const snap = await getDocs(collection(db, 'people', pid, 'goals'));
      const recent = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((g) => g.week && weeks.includes(g.week.n));
      return Promise.all(recent.map(async (g) => {
        const cs = await getDocs(query(collection(db, 'people', pid, 'goals', g.id, 'cheers'), where('n', '==', g.week.n))).catch(() => null);
        const from = cs ? cs.docs.map((d) => d.data().from) : [];
        return { person: pid, goal: g, week: g.week, cheers: from.length, cheered: from.includes(me) };
      }));
    } catch {
      return []; // a private account that hasn't accepted you (yet)
    }
  }));
  return lists.flat().sort((a, b) => b.week.n - a.week.n);
}

function notify(to, type, from, goal, week) {
  const id = goal ? `${type}_${goal}_${from}` : `${type}_${from}`;
  // sentAt is the server's clock: the rules let the same news come again
  // once a day at most.
  setDoc(doc(db, 'users', to, 'notifications', id), { type, from, at: now(), read: false, sentAt: serverTimestamp(), ...(goal ? { goal } : {}), ...(week ? { week } : {}) })
    .then(() => notifyServer(to, type, goal), () => { /* told them already today */ });
}

// ---- Blocking and reporting ---------------------------------------------------

// Block: in one batch, add them to your blocked list and end every follow
// and request between you, both ways. The rules then stop them following
// you again, seeing your goals or sending you notifications.
// (Their own "following" list may still have you; their app drops it.)
export async function block(me, target) {
  const batch = writeBatch(db);
  batch.set(blockedDoc(me, target), { at: now() });
  batch.delete(followerDoc(me, target));
  batch.delete(requestDoc(me, target));
  batch.delete(followerDoc(target, me));
  batch.delete(requestDoc(target, me));
  batch.delete(followingDoc(me, target));
  await batch.commit();
}

export async function unblock(me, target) {
  const batch = writeBatch(db);
  batch.delete(blockedDoc(me, target));
  await batch.commit();
}

// A report goes to reports/{you}_{them}: one per person you report, so
// reporting them again replaces it. Nobody can read it in the app.
export async function report(me, target, reason, details) {
  await setDoc(doc(db, 'reports', `${me}_${target}`), { from: me, target, reason, details, at: now() });
}

// ---- Stealing a goal -------------------------------------------------------

// Tapping "Steal this goal" remembers which goal, then opens the new-goal
// form filled in with it (editor.js). Kept in memory only.
let stealing = null; // { owner, ownerName, goalId, goal }
export const startSteal = (s) => { stealing = s; };
export const getSteal = () => stealing;

// The goal to start from: same title, kind, category, target and steps,
// with no progress yet.
export function stealTemplate(goal) {
  return {
    title: goal.title, kind: goal.kind, category: goal.category, why: '',
    target: goal.target ?? '', current: 0, unit: goal.unit || '', achieved: false,
    steps: (goal.steps || []).map((s) => ({ text: s.text, done: false })),
  };
}

// After your copy (copyId) is saved: count the steal and tell the owner.
// The writes go to the server in order, so the rules can check that your
// copy exists. Stealing the same goal again doesn't count twice (the rules
// refuse a second record), so that error is ignored.
export function recordSteal(me, copyId) {
  if (!stealing) return;
  const { owner, goalId } = stealing;
  stealing = null;
  setDoc(doc(db, 'people', owner, 'steals', `${goalId}_${me}`), { goal: goalId, from: me, at: now(), copy: copyId })
    .then(() => notify(owner, 'stole', me, goalId), () => { /* stolen before */ });
}

// ---- Who you follow ---------------------------------------------------------

// If someone declined your request, your own list still has them: remove it.
export async function forgetStale(me, target) {
  const batch = writeBatch(db);
  batch.delete(followingDoc(me, target));
  await batch.commit();
}

// Opening the notifications screen marks them as seen.
export function markRead(me, notifications) {
  const unread = notifications.filter((n) => !n.read);
  if (!unread.length) return;
  const batch = writeBatch(db);
  unread.forEach((n) => batch.update(doc(db, 'users', me, 'notifications', n.id), { read: true }));
  batch.commit().catch((err) => console.error('Marking notifications read failed:', err));
}
