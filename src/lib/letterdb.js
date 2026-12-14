/*
  A second, cache-free connection to Firestore, used only for the letter.

  The main connection (firebase.js) keeps a copy of everything it touches on
  the phone, so the app works offline. For the sealed letter that's a
  problem: a copy on the phone could be dug out before December 31.
  "Firestore Lite" talks to the server directly and keeps nothing, so the
  only copy of the letter is on Google's server, behind the security rules.

  It's loaded only when needed (import() below), so it doesn't slow down
  the rest of the app.
*/
import { app, usingEmulator } from './firebase.js';

let lite = null;

export async function letterDb() {
  if (!lite) {
    const fs = await import('firebase/firestore/lite');
    const db = fs.getFirestore(app);
    if (usingEmulator) fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    lite = { db, ...fs };
  }
  return lite;
}
