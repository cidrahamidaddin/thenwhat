/*
  npm run reports: lists the reports people sent (reports/ in Firestore),
  oldest first, with usernames instead of ids. Only you can run it: it
  uses the Firebase CLI's sign-in on this computer (`npx firebase login`).
  It only reads; it changes nothing.

  The app itself can never read reports (firestore.rules); this works
  because your Google account owns the project, which skips the rules.
*/
const path = require('path');
const lib = path.join(__dirname, '..', 'node_modules', 'firebase-tools', 'lib');
const { requireAuth } = require(path.join(lib, 'requireAuth'));
const { getGlobalDefaultAccount } = require(path.join(lib, 'auth'));
const { Client } = require(path.join(lib, 'apiv2'));

const ROOT = '/projects/thenwhat-4305e/databases/(default)/documents';

(async () => {
  await requireAuth({ ...getGlobalDefaultAccount() });
  const api = new Client({ urlPrefix: 'https://firestore.googleapis.com', auth: true, apiVersion: 'v1' });
  // Firestore's REST answers wrap each value in its type, e.g. { stringValue: 'hi' }.
  const val = (f) => f && (f.stringValue ?? f.booleanValue ?? f.integerValue);

  const docs = [];
  let pageToken = '';
  do {
    const res = await api.get(`${ROOT}/reports`, { queryParams: { pageSize: '300', ...(pageToken ? { pageToken } : {}) } });
    docs.push(...(res.body.documents || []));
    pageToken = res.body.nextPageToken;
  } while (pageToken);
  console.log(`Reports: ${docs.length}`);

  const names = new Map();
  const nameOf = async (uid) => {
    if (!names.has(uid)) {
      try { names.set(uid, val((await api.get(`${ROOT}/people/${uid}`)).body.fields.name)); }
      catch { names.set(uid, '(account deleted)'); }
    }
    return names.get(uid);
  };

  docs.sort((a, b) => val(a.fields.at).localeCompare(val(b.fields.at)));
  for (const { fields: f } of docs) {
    console.log(`
${val(f.at)}
  reported: ${await nameOf(val(f.target))} (${val(f.target)})
  by:       ${await nameOf(val(f.from))}
  reason:   ${val(f.reason)}
  details:  ${val(f.details)}`);
  }
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
