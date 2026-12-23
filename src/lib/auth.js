/*
  Google sign-in.

  Two ways to sign in:
   - redirect: the whole page goes to Google and comes back. Used on the
     hosted site, because pop-ups don't work in an iPhone home-screen app.
   - pop-up: a small Google window. Used on this computer while developing,
     because redirect needs the app and sign-in on the same address.
*/
import { disablePush } from './push.js';
import {
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut as fbSignOut, signInWithCredential,
  reauthenticateWithPopup, reauthenticateWithRedirect, deleteUser,
} from 'firebase/auth';
import { auth, usingEmulator } from './firebase.js';

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' }); // always let you pick the account

const useRedirect = () => auth.config.authDomain === location.hostname;

export async function signIn() {
  if (useRedirect()) await signInWithRedirect(auth, provider);
  else await signInWithPopup(auth, provider);
}

// ---- Deleting the account ----------------------------------------------------
// Google only lets an account be deleted a few minutes after signing in, so
// people can't delete someone's account on a phone left signed in. We check
// the time of the last sign-in (from the ID token) and, if it's too long ago,
// ask Google to confirm it's you again.
export async function signedInRecently() {
  const { authTime } = await auth.currentUser.getIdTokenResult(true);
  return Date.now() - Date.parse(authTime) < 4 * 60 * 1000;
}

// On the hosted site this leaves the page for Google and comes back:
// main.js then carries on (see DELETE_AFTER_REAUTH).
export async function reauthenticate() {
  if (useRedirect()) await reauthenticateWithRedirect(auth.currentUser, provider);
  else await reauthenticateWithPopup(auth.currentUser, provider);
}

// Deleting your account, part 2: the sign-in itself.
export const deleteSignedInUser = () => deleteUser(auth.currentUser);

export async function signOut() {
  // This device stops getting your phone notifications.
  if (auth.currentUser) await disablePush(auth.currentUser.uid).catch(() => {});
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

// Testing only, and only with ?emulator on this computer: sign in as a
// made-up Google account without opening Google at all. The Auth emulator
// accepts this fake account; the real Firebase never would.
if (usingEmulator) {
  // Tests skip the "choose your username" screen, unless they pass
  // { askName: true } to test that screen itself.
  window.__testSignIn = (email = 'tester@example.com', { askName = false, name = 'Test Person' } = {}) => {
    if (askName) sessionStorage.removeItem('thenwhat.testNoName');
    else sessionStorage.setItem('thenwhat.testNoName', '1');
    return signInWithCredential(auth,
      GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name })));
  };
}
