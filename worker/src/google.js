/*
  Talking to Firebase from Cloudflare.

  - Firestore, through its REST API. The worker signs in as a Google
    "service account" (a robot account) whose key is in the FIREBASE_SA
    secret. It can read and write the database; the security rules don't
    apply to it, so it checks things itself.
  - Checking who is calling: the app sends its Firebase sign-in token
    (an ID token); we check Google's signature on it, so `uid` can be
    trusted.

  For tests, FIRESTORE_URL points at the Firebase emulator, which takes
  "Bearer owner" and signs no tokens.
*/
import { b64u, unb64u } from './webpush.js';

export const PROJECT = 'thenwhat-4305e';
const te = new TextEncoder();
const isEmulator = (env) => !!env.FIRESTORE_URL && /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.FIRESTORE_URL);
const docsUrl = (env) => `${env.FIRESTORE_URL || 'https://firestore.googleapis.com/v1'}/projects/${PROJECT}/databases/(default)/documents`;

// ---- Signing in as the service account -------------------------------------
let access; // { token, exp }, kept while this worker instance lives
async function accessToken(env) {
  if (isEmulator(env)) return 'owner';
  const now = Math.floor(Date.now() / 1000);
  if (access && access.exp > now + 60) return access.token;
  const sa = JSON.parse(env.FIREBASE_SA);
  const pem = sa.private_key.replace(/-----[^-]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', unb64u(pem.replace(/\+/g, '-').replace(/\//g, '_')),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const head = b64u(te.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64u(te.encode(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  })));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, te.encode(`${head}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claims}.${b64u(sig)}`,
  });
  if (!res.ok) throw new Error(`Google sign-in failed: ${res.status}`);
  const json = await res.json();
  access = { token: json.access_token, exp: now + json.expires_in };
  return access.token;
}

// ---- Firestore -----------------------------------------------------------
// Firestore's REST API wraps every value in its type: { stringValue: "x" }.
function decode(v) {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('mapValue' in v) return decodeFields(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  return undefined;
}
const decodeFields = (fields = {}) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decode(v)]));
// "projects/p/databases/(default)/documents/users/abc/goals/g1" -> "users/abc/goals/g1"
const relPath = (name) => name.split('/documents/')[1];
const asDoc = (d) => ({ path: relPath(d.name), id: d.name.split('/').pop(), ...decodeFields(d.fields) });

async function call(env, url, init = {}) {
  return fetch(url, { ...init, headers: { Authorization: `Bearer ${await accessToken(env)}`, 'Content-Type': 'application/json', ...init.headers } });
}

export async function getDoc(env, path) {
  const res = await call(env, `${docsUrl(env)}/${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading ${path} failed: ${res.status}`);
  return asDoc(await res.json());
}

// Several documents in one request.
export async function getDocs(env, paths) {
  if (!paths.length) return [];
  const root = docsUrl(env).replace(/^https?:\/\/[^/]+\/v1\//, '');
  const res = await call(env, `${docsUrl(env)}:batchGet`, {
    method: 'POST', body: JSON.stringify({ documents: paths.map((p) => `${root}/${p}`) }),
  });
  if (!res.ok) throw new Error(`Reading documents failed: ${res.status}`);
  return (await res.json()).filter((r) => r.found).map((r) => asDoc(r.found));
}

// Write new documents, up to 500 at once. docs: [{ path, fields: { name: string | boolean } }]
export async function createDocs(env, docs) {
  const root = docsUrl(env).replace(/^https?:\/\/[^/]+\/v1\//, '');
  const enc = (v) => (typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) });
  for (let i = 0; i < docs.length; i += 500) {
    const writes = docs.slice(i, i + 500).map((d) => ({
      update: { name: `${root}/${d.path}`, fields: Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, enc(v)])) },
    }));
    const res = await call(env, `${docsUrl(env)}:commit`, { method: 'POST', body: JSON.stringify({ writes }) });
    if (!res.ok) throw new Error(`Writing documents failed: ${res.status}`);
  }
}

// A query; `parent` is "" (the whole database) or a document path.
export async function query(env, parent, structuredQuery) {
  const res = await call(env, `${docsUrl(env)}${parent ? `/${parent}` : ''}:runQuery`, {
    method: 'POST', body: JSON.stringify({ structuredQuery }),
  });
  if (!res.ok) throw new Error(`Query failed: ${res.status}`);
  return (await res.json()).filter((r) => r.document).map((r) => asDoc(r.document));
}

// Set one true/false field on a document that exists.
export async function setFlag(env, path, field) {
  const res = await call(env, `${docsUrl(env)}/${path}?updateMask.fieldPaths=${field}&currentDocument.exists=true`, {
    method: 'PATCH', body: JSON.stringify({ fields: { [field]: { booleanValue: true } } }),
  });
  return res.ok;
}

export async function deleteDoc(env, path) {
  await call(env, `${docsUrl(env)}/${path}`, { method: 'DELETE' });
}

// ---- Who's calling ------------------------------------------------------
const parseJwt = (part) => JSON.parse(new TextDecoder().decode(unb64u(part)));

// Google's public keys for Firebase sign-in tokens. They change every few
// hours; Cloudflare's cache keeps them as long as Google says to.
async function signingKeys() {
  const url = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
  const cache = caches.default;
  let res = await cache.match(url);
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error('Could not get Google keys');
    await cache.put(url, res.clone());
  }
  return (await res.json()).keys;
}

// Returns the caller's uid, or null if the token isn't a valid one for
// this project.
export async function verifyIdToken(env, token) {
  const parts = (token || '').split('.');
  if (parts.length !== 3) return null;
  const head = parseJwt(parts[0]);
  const claims = parseJwt(parts[1]);
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== PROJECT || claims.iss !== `https://securetoken.google.com/${PROJECT}`) return null;
  if (!(claims.exp > now) || claims.iat > now + 300 || !claims.sub) return null;
  if (isEmulator(env) && env.EMULATOR === '1' && head.alg === 'none') return claims.sub; // test sign-ins
  if (head.alg !== 'RS256') return null;
  const jwk = (await signingKeys()).find((k) => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(parts[2]), te.encode(`${parts[0]}.${parts[1]}`));
  return ok ? claims.sub : null;
}
