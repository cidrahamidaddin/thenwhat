/*
  Where the push server is, and its public key. Both are filled in once,
  during setup (worker/setup-vapid.mjs writes the key; the server's
  address comes from `npx wrangler deploy`). Until then, the switches in
  Settings say notifications aren't available yet.
*/
export const VAPID_PUBLIC = 'BMsHU9gnoXbk6wncEf2tGmehzwzVcO04LUvNR38lC5yqxpss4gHix0DPBXLOBerWEOd4NAd1jXtI6BLwLiQW3as';
export const PUSH_SERVER = 'https://thenwhat-push.thenwhat.workers.dev';
