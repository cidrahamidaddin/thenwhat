/*
  Then What?'s push server, on Cloudflare Workers (free plan, no card).

  Two jobs:

  1. POST /notify  { to, type, goal? }
     The app calls this right after saving a notification for someone
     (type follow / accepted / stole) or a follow request (type request).
     We check the caller's sign-in, then check the database really has
     that notification from them, so nobody can send made-up ones. Each
     is sent once ("pushed" is set on it).

  2. Every 10 minutes (the cron in wrangler.toml): reminders, at about
     8pm in each person's own time zone:
       - the last day of each week of 2027 (weeks from Jan 1: Jan 1-7, ...):
         the weekly check, if a goal isn't answered yet; the day before
         the next week ends: "last week's closes tonight", if still not
     Each device saves `slot`: the minute of the day, in UTC, when it's
     8pm there (plus 0-50 minutes, so not everyone is sent to at once).
     A run only reads the devices whose slot it is.

  3. POST /announce  { en, ar, open, send, to?, phone? }
     Only the app's owner (ADMIN_UID): one message to everyone who turned
     notifications on, in each person's language. Without send: true it
     only counts who would get it (the admin page asks before sending).
     to: a list of uids, to send only to those people.

  Devices: users/{uid}/pushSubs/{id}, saved by the app (src/lib/push.js).
*/
import { sendPush } from './webpush.js';
import { getDoc, getDocs, query, setFlag, deleteDoc, verifyIdToken, createDocs } from './google.js';
import { reminderFor } from './reminders.js';

const ORIGINS = ['https://thenwhat.web.app', 'https://thenwhat.firebaseapp.com', 'https://thenwhat-4305e.web.app',
  'https://thenwhat-4305e.firebaseapp.com', 'http://localhost:5173', 'http://127.0.0.1:5173'];

const TEXT = {
  en: {
    app: 'Then What?',
    someone: 'Someone',
    follow: (n) => `${n} started following you.`,
    accepted: (n) => `${n} accepted your follow request.`,
    stole: (n, g) => (g ? `${n} stole your goal “${g}”.` : `${n} stole one of your goals.`),
    request: (n) => `${n} wants to follow you.`,
    cheer: (n, g) => (g ? `${n} cheered you on “${g}”.` : `${n} cheered you on one of your goals.`),
    week: 'Did you work on your goals this week?',
    weekLast: 'Last week’s check closes tonight.',
  },
  ar: {
    app: 'وبعدين؟',
    someone: 'شخص ما',
    follow: (n) => `${n} بدأ متابعتك.`,
    accepted: (n) => `${n} قبل طلب متابعتك.`,
    stole: (n, g) => (g ? `${n} سرق هدفك «${g}».` : `${n} سرق أحد أهدافك.`),
    request: (n) => `${n} يريد متابعتك.`,
    cheer: (n, g) => (g ? `${n} شجّعك على «${g}».` : `${n} شجّعك على أحد أهدافك.`),
    week: 'هل اشتغلت على أهدافك هذا الأسبوع؟',
    weekLast: 'سؤال الأسبوع الماضي يُقفل الليلة.',
  },
};
const words = (user) => TEXT[user?.lang] || TEXT.en;

// A user's devices, for the kind of notification ('social' or 'reminders').
async function devices(env, uid, kind) {
  const subs = await query(env, `users/${uid}`, { from: [{ collectionId: 'pushSubs' }] });
  return subs.filter((s) => s[kind] && s.endpoint && s.p256dh && s.auth);
}

async function sendAll(env, subs, message, urgency) {
  await Promise.all(subs.map(async (s) => {
    try {
      const status = await sendPush(s, message, env, urgency);
      if (status === 404 || status === 410) await deleteDoc(env, s.path); // that device is gone
      else if (status >= 400) console.warn('Push refused', status, new URL(s.endpoint).host);
    } catch (err) {
      console.warn('Push failed', err.message);
    }
  }));
}

// ---- 1. Instant notifications -----------------------------------------------
async function notify(env, from, { to, type, goal }) {
  if (typeof to !== 'string' || !to || to === from || to.includes('/')) return 'bad';
  if (goal !== undefined && (typeof goal !== 'string' || !goal || goal.includes('/'))) return 'bad';

  // The thing we're telling them about must really be in the database.
  let path;
  if (type === 'request') path = `people/${to}/requests/${from}`;
  else if (type === 'follow' || type === 'accepted') path = `users/${to}/notifications/${type}_${from}`;
  else if (type === 'stole' && goal) path = `users/${to}/notifications/stole_${goal}_${from}`;
  else if (type === 'cheer' && goal) path = `users/${to}/notifications/cheer_${goal}_${from}`;
  else return 'bad';
  const [item, blocked] = await Promise.all([getDoc(env, path), getDoc(env, `people/${to}/blocked/${from}`)]);
  if (!item || item.pushed || blocked) return 'skip';
  if (type !== 'request' && (item.from !== from || item.read)) return 'skip';

  const subs = await devices(env, to, 'social');
  // Mark it sent first, so calling again doesn't send it again.
  if (!(await setFlag(env, path, 'pushed')) || !subs.length) return 'skip';

  const [user, sender, stolen] = await getDocs(env, [`users/${to}`, `people/${from}`, ...(type === 'stole' || type === 'cheer' ? [`users/${to}/goals/${goal}`] : [])])
    .then((docs) => [docs.find((d) => d.path === `users/${to}`), docs.find((d) => d.path === `people/${from}`), docs.find((d) => d.path === `users/${to}/goals/${goal}`)]);
  const w = words(user);
  const name = sender?.name || w.someone;
  let body;
  let link = `/#/u/${encodeURIComponent(from)}`;
  if (type === 'stole' || type === 'cheer') {
    body = w[type](name, stolen?.title);
    if (stolen) link = type === 'cheer'
      ? `/?cheer=${encodeURIComponent(goal)}#/goal/${encodeURIComponent(goal)}` // the goal page rains claps
      : `/#/goal/${encodeURIComponent(goal)}`;
  } else if (type === 'request') {
    body = w.request(name);
    link = '/#/notifications'; // where Accept and Decline are
  } else {
    body = w[type](name);
  }
  // The message is the title: iPhone adds "from Then What?" under it by
  // itself, so the app's name isn't repeated.
  await sendAll(env, subs, { title: body, link, tag: `${type}_${from}` }, 'high');
  return 'sent';
}

// ---- 2. Reminders ---------------------------------------------------------
export async function runReminders(env, when) {
  const slot = Math.floor((when.getUTCHours() * 60 + when.getUTCMinutes()) / 10) * 10;
  const subs = (await query(env, '', {
    from: [{ collectionId: 'pushSubs', allDescendants: true }],
    where: { fieldFilter: { field: { fieldPath: 'slot' }, op: 'EQUAL', value: { integerValue: String(slot) } } },
  })).filter((s) => s.reminders && s.endpoint && s.p256dh && s.auth);
  if (!subs.length) return 0;

  // Group devices by person: users/{uid}/pushSubs/{id}
  const people = new Map();
  for (const s of subs) {
    const uid = s.path.split('/')[1];
    if (!people.has(uid)) people.set(uid, []);
    people.get(uid).push(s);
  }
  const users = await getDocs(env, [...people.keys()].map((uid) => `users/${uid}`));
  let sent = 0;
  await Promise.all([...people].map(async ([uid, list]) => {
    const tz = list[0].tz || 'Asia/Riyadh';
    const goals = await query(env, `users/${uid}`, { from: [{ collectionId: 'goals' }] });
    const kind = reminderFor(goals, when, tz);
    if (!kind) return;
    const w = words(users.find((u) => u.path === `users/${uid}`));
    await sendAll(env, list, { title: w[kind], link: '/#/home', tag: 'reminder' }, 'normal');
    sent += list.length;
  }));
  return sent;
}

// ---- 3. Announcements (the owner only) --------------------------------------
// Every chosen person (everyone, or `to`) gets it on the app's notifications
// page (users/{uid}/notifications/news_...), and, if `phone` and they have
// notifications on, on their phone too.
const ADMIN_UID = 'G3HSL4eQ1zeY4RkIRsQrfqRcCwk2'; // same as src/screens/admin.js
const OPENS = { home: '/#/home', banner: '/?banner#/profile' };
const OWN = ['thenwhat.web.app', 'thenwhat.firebaseapp.com', 'thenwhat-4305e.web.app', 'thenwhat-4305e.firebaseapp.com'];
// open: 'home', 'banner', or a link (https://...). A link to the app itself
// is kept as just its page (/#/...), so it opens inside the app.
function whereTo(open) {
  if (OPENS[open]) return OPENS[open];
  if (typeof open !== 'string' || open.length > 300) return null;
  let u;
  try { u = new URL(open); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  return OWN.includes(u.hostname) ? (u.pathname + u.search + u.hash) || '/' : u.href;
}
async function announce(env, { en, ar, open, send, to, phone = true }) {
  const clean = (s) => (typeof s === 'string' ? s.trim().slice(0, 140) : '');
  en = clean(en); ar = clean(ar);
  const link = whereTo(open);
  if (!en || !ar || !link) return { error: 'bad' };
  if (to !== undefined && (!Array.isArray(to) || !to.length || to.some((u) => typeof u !== 'string' || !u || u.includes('/')))) return { error: 'bad' };
  // Who: every account (users/{uid}), or the chosen ones.
  // (people/{uid} too: someone with a profile may have no users/{uid} yet.)
  const [accounts, profiles] = await Promise.all([
    query(env, '', { from: [{ collectionId: 'users' }] }),
    query(env, '', { from: [{ collectionId: 'people' }] }),
  ]);
  const byId = new Map(accounts.map((u) => [u.id, u]));
  for (const p of profiles) if (!byId.has(p.id)) byId.set(p.id, { id: p.id });
  const users = [...byId.values()].filter((u) => !to || to.includes(u.id));
  // Their devices with either kind of phone notification on.
  const subs = (await query(env, '', { from: [{ collectionId: 'pushSubs', allDescendants: true }] }))
    .filter((s) => (s.social || s.reminders) && s.endpoint && s.p256dh && s.auth);
  const devicesOf = new Map();
  for (const s of subs) {
    const uid = s.path.split('/')[1];
    if (!users.some((u) => u.id === uid)) continue;
    if (!devicesOf.has(uid)) devicesOf.set(uid, []);
    devicesOf.get(uid).push(s);
  }
  const devices = [...devicesOf.values()].reduce((n, l) => n + l.length, 0);
  if (!send) return { people: users.length, devices, uids: [...devicesOf.keys()] };

  const id = `news_${Date.now()}`;
  const text = (u) => (u.lang === 'ar' ? ar : en);
  await createDocs(env, users.map((u) => ({
    path: `users/${u.id}/notifications/${id}`,
    fields: { type: 'news', text: text(u), link, at: new Date().toISOString(), read: false },
  })));
  if (phone) {
    await Promise.all(users.filter((u) => devicesOf.has(u.id))
      .map((u) => sendAll(env, devicesOf.get(u.id), { title: text(u), link, tag: id }, 'normal')));
  }
  return { people: users.length, devices: phone ? devices : 0, sent: true };
}

// ---- The web part --------------------------------------------------------
function cors(req) {
  const origin = req.headers.get('Origin');
  return ORIGINS.includes(origin) ? {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  } : {};
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const headers = cors(req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (url.pathname === '/notify' && req.method === 'POST') {
      const from = await verifyIdToken(env, (req.headers.get('Authorization') || '').replace(/^Bearer /, ''));
      if (!from) return new Response('Not signed in', { status: 401, headers });
      let body;
      try { body = await req.json(); } catch { return new Response('Bad request', { status: 400, headers }); }
      try {
        const result = await notify(env, from, body || {});
        return new Response(result, { status: result === 'bad' ? 400 : 200, headers });
      } catch (err) {
        console.error('notify', err.message);
        return new Response('Error', { status: 500, headers });
      }
    }
    if (url.pathname === '/announce' && req.method === 'POST') {
      const from = await verifyIdToken(env, (req.headers.get('Authorization') || '').replace(/^Bearer /, ''));
      if (from !== ADMIN_UID) return new Response('Not allowed', { status: 403, headers });
      let body;
      try { body = await req.json(); } catch { return new Response('Bad request', { status: 400, headers }); }
      try {
        const result = await announce(env, body || {});
        return Response.json(result, { status: result.error ? 400 : 200, headers });
      } catch (err) {
        console.error('announce', err.message);
        return new Response('Error', { status: 500, headers });
      }
    }
    // Tests run the reminders by hand (only against the emulator).
    if (url.pathname === '/test-reminders' && env.EMULATOR === '1' && env.FIRESTORE_URL?.startsWith('http://127.0.0.1')) {
      const when = new Date(url.searchParams.get('at'));
      return new Response(String(await runReminders(env, when)));
    }
    return new Response('Then What? push server', { headers });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runReminders(env, new Date(event.scheduledTime)).catch((err) => console.error('reminders', err.message)));
  },
};
