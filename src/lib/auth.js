/*
  Google sign-in.

  Two ways to sign in:
   - redirect: the whole page goes to Google and comes back. Used on the
     hosted site, because pop-ups don't work in an iPhone home-screen app.
   - pop-up: a small Google window. Used on this computer while developing,
     because redirect needs the app and sign-in on the same address.
*/
import {
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut as fbSignOut,
} from 'firebase/auth';
import { auth } from './firebase.js';

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' }); // always let you pick the account

const useRedirect = () => auth.config.authDomain === location.hostname;

export async function signIn() {
  if (useRedirect()) await signInWithRedirect(auth, provider);
  else await signInWithPopup(auth, provider);
}

export function signOut() {
  return fbSignOut(auth);
}

// Calls callback(user) now and whenever someone signs in or out.
// user is null when signed out.
export function onUser(callback) {
  return onAuthStateChanged(auth, callback);
}

// After a redirect sign-in, this reports any error that happened at Google.
export function redirectError() {
  return getRedirectResult(auth).then(() => null, (err) => err);
}
