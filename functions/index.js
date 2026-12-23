/*
  Phone notifications ("push"). This file runs on Firebase's servers, not
  in the app: phones can only be sent notifications by a server holding
  the project's private key, so it can't be done from someone's phone.

  It wakes up when one of these is saved, and sends the person it's for a
  notification on every device where they turned phone notifications on:
    users/{uid}/notifications/{id}   "X started following you",
                                     "X accepted your follow request",
                                     "X stole your goal"
    people/{uid}/requests/{fid}      "X wants to follow you"

  Where to send it: users/{uid}/pushTokens/{token}, one document per device
  (the app saves it when you switch phone notifications on in Settings).
  A token that no longer works (app uninstalled, notifications turned off
  in the phone's settings) is deleted here.

  The message is "data only": the app's service worker (public/sw.js)
  shows it, so it looks the same everywhere and opens the right screen.

  Runs in me-central2, the same region as the database (Firestore
  triggers have to). In the emulator nothing is sent: the message is
  written to _pushTest/ instead, so tests can check it.
*/
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { setGlobalOptions, logger } = require('firebase-functions/v2');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

initializeApp();
const db = getFirestore();
setGlobalOptions({ region: 'me-central2', maxInstances: 3, memory: '256MiB' });

const inEmulator = process.env.FUNCTIONS_EMULATOR === 'true';

// The words, in the person's language (users/{uid}.lang).
const TEXT = {
  en: {
    app: 'Then What?',
    follow: (n) => `${n} started following you.`,
    accepted: (n) => `${n} accepted your follow request.`,
    stole: (n, g) => (g ? `${n} stole your goal “${g}”.` : `${n} stole one of your goals.`),
    request: (n) => `${n} wants to follow you.`,
    someone: 'Someone',
  },
  ar: {
    app: 'وبعدين؟',
    follow: (n) => `${n} بدأ متابعتك.`,
    accepted: (n) => `${n} قبل طلب متابعتك.`,
    stole: (n, g) => (g ? `${n} سرق هدفك «${g}».` : `${n} سرق أحد أهدافك.`),
    request: (n) => `${n} يريد متابعتك.`,
    someone: 'شخص ما',
  },
};

async function send(uid, from, type, goalId) {
  // Nothing from someone you blocked.
  if ((await db.doc(`people/${uid}/blocked/${from}`).get()).exists) return;

  const [user, sender, tokens] = await Promise.all([
    db.doc(`users/${uid}`).get(),
    db.doc(`people/${from}`).get(),
    db.collection(`users/${uid}/pushTokens`).get(),
  ]);
  if (tokens.empty) return; // phone notifications are off on every device
  const words = TEXT[user.get('lang')] || TEXT.en;
  const name = sender.get('name') || words.someone;

  let body;
  let link = `/#/u/${encodeURIComponent(from)}`;
  if (type === 'stole') {
    const goal = goalId ? await db.doc(`users/${uid}/goals/${goalId}`).get() : null;
    body = words.stole(name, goal?.get('title'));
    if (goal?.exists) link = `/#/goal/${encodeURIComponent(goalId)}`;
  } else if (type === 'request') {
    body = words.request(name);
    link = '/#/notifications'; // where Accept and Decline are
  } else {
    body = words[type](name);
  }

  const data = { title: words.app, body, link, tag: `${type}_${from}` };
  const ids = tokens.docs.map((d) => d.id);
  if (inEmulator) {
    await db.collection('_pushTest').add({ uid, tokens: ids, ...data });
    return;
  }
  const res = await getMessaging().sendEachForMulticast({
    tokens: ids,
    data,
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  });
  // Forget devices that can't get notifications any more.
  const gone = [];
  res.responses.forEach((r, i) => {
    const code = r.error?.code || '';
    if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token') || code.includes('invalid-argument')) {
      gone.push(tokens.docs[i].ref.delete());
    } else if (r.error) {
      logger.warn('Push failed', { uid, code });
    }
  });
  await Promise.all(gone);
}

exports.pushOnNotification = onDocumentCreated('users/{uid}/notifications/{nid}', async (event) => {
  const n = event.data?.data();
  // read: true = a note you made for yourself (when you accept someone),
  // which doesn't need a notification.
  if (!n || n.read || !['follow', 'accepted', 'stole'].includes(n.type)) return;
  await send(event.params.uid, n.from, n.type, n.goal);
});

exports.pushOnRequest = onDocumentCreated('people/{uid}/requests/{fid}', async (event) => {
  await send(event.params.uid, event.params.fid, 'request');
});
