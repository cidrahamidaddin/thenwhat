/*
  Web push, by hand (no library), with the browser crypto built into
  Cloudflare Workers.

  A browser that allows notifications gives the app a "subscription":
    endpoint   where to send (a URL at Google, Apple or Mozilla)
    p256dh     the browser's public key: messages are encrypted to it,
               so the push service in between can't read them
    auth       a shared secret, mixed into the encryption
  Each send is:
   1. encrypt the message (RFC 8291, "aes128gcm")
   2. sign a short token with our VAPID key (RFC 8292), so the push
      service knows the message comes from this app's server
   3. POST it to the endpoint
*/
const te = new TextEncoder();

export function b64u(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};

// HKDF (extract + expand) with SHA-256.
async function hkdf(salt, ikm, info, bytes) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

// Encrypt `text` for one subscription. Returns the request body.
export async function encrypt(text, p256dh, auth) {
  const uaPublic = unb64u(p256dh);
  const authSecret = unb64u(auth);
  // A fresh key pair for every message.
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));

  const ikm = await hkdf(authSecret, shared, concat(te.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);

  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(te.encode(text), new Uint8Array([2])); // 2 = last (and only) record
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));

  // Header: salt, record size, the length of our public key, our public key.
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, sealed);
}

// The VAPID key: a P-256 key pair, saved as a JWK in the VAPID_PRIVATE_JWK
// secret. The public half is also in the app (src/lib/pushConfig.js).
let vapid;
async function vapidKey(env) {
  if (!vapid) {
    const jwk = JSON.parse(env.VAPID_PRIVATE_JWK);
    vapid = {
      key: await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']),
      publicKey: b64u(concat(new Uint8Array([4]), unb64u(jwk.x), unb64u(jwk.y))),
      tokens: new Map(),
    };
  }
  return vapid;
}

async function vapidHeader(endpoint, env) {
  const v = await vapidKey(env);
  const aud = new URL(endpoint).origin;
  const now = Math.floor(Date.now() / 1000);
  let token = v.tokens.get(aud);
  if (!token || token.exp < now + 600) {
    const exp = now + 12 * 3600;
    const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
    // sub: how push services can reach the sender if something's wrong.
    const body = b64u(te.encode(JSON.stringify({ aud, exp, sub: 'https://thenwhat.web.app' })));
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, te.encode(`${head}.${body}`));
    token = { jwt: `${head}.${body}.${b64u(sig)}`, exp };
    v.tokens.set(aud, token);
  }
  return `vapid t=${token.jwt}, k=${v.publicKey}`;
}

// Send `message` (an object, sent as JSON) to one subscription.
// Returns the push service's HTTP status: 201 = sent; 404 or 410 = this
// subscription is gone for good (delete it).
export async function sendPush(sub, message, env, urgency = 'high') {
  const body = await encrypt(JSON.stringify(message), sub.p256dh, sub.auth);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(sub.endpoint, env),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400', // keep trying for a day if the phone is off
      Urgency: urgency,
    },
    body,
  });
  return res.status;
}
