/*
  Where the push server is, and its public key. Both are filled in once,
  during setup (worker/setup-vapid.mjs writes the key; the server's
  address comes from `npx wrangler deploy`). Until then, the switches in
  Settings say notifications aren't available yet.
*/
export const VAPID_PUBLIC = '';
export const PUSH_SERVER = '';
