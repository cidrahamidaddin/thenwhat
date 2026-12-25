/*
  Run once: makes the VAPID key pair (the key that signs our pushes).
   - The private key is printed to stdout, to pipe straight into
     Cloudflare without showing it:
       node setup-vapid.mjs | npx wrangler secret put VAPID_PRIVATE_JWK
   - The public key goes into the app: ../src/lib/pushConfig.js
  Running it again makes a new pair, and every device has to turn
  notifications on again, so only run it once.
*/
import { writeFileSync, readFileSync } from 'node:fs';
const { webcrypto: crypto } = await import('node:crypto');

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
const publicKey = Buffer.from(raw).toString('base64url');

const file = new URL('../src/lib/pushConfig.js', import.meta.url);
const text = readFileSync(file, 'utf8').replace(/export const VAPID_PUBLIC = '[^']*';/, `export const VAPID_PUBLIC = '${publicKey}';`);
writeFileSync(file, text);
process.stderr.write(`Public key saved in src/lib/pushConfig.js\n`);
process.stdout.write(JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }));
