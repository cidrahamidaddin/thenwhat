/*
  Deleting an account: everything in the database (store.js), then the
  Google sign-in (auth.js), then what's left on this device.

  The person has already said yes twice by the time deleteAccount() runs
  (see the account page, menu.js).
*/
import { deleteAllData, getUid } from './store.js';
import { signedInRecently, reauthenticate, deleteSignedInUser } from './auth.js';

// Set while away at Google to confirm it's you, so main.js can finish
// the deletion when the page comes back.
export const DELETE_AFTER_REAUTH = 'thenwhat.deleteAfterReauth';
// Shown once on the sign-in screen afterwards: "Your account is deleted".
export const GOODBYE = 'thenwhat.goodbye';

// True if Google needs you to sign in again first.
export async function needsReauth() {
  return !(await signedInRecently());
}

export async function confirmIdentity() {
  sessionStorage.setItem(DELETE_AFTER_REAUTH, '1');
  await reauthenticate(); // on the hosted site, the page leaves here
  sessionStorage.removeItem(DELETE_AFTER_REAUTH);
}

// While deleting, main.js shows "Deleting your account…" instead of a screen.
let deleting = false;
export const isDeleting = () => deleting;

export async function deleteAccount() {
  deleting = true;
  try {
    const uid = getUid();
    await deleteAllData();
    sessionStorage.setItem(GOODBYE, '1');
    await deleteSignedInUser(); // main.js sees the sign-out and shows sign-in
    // Things kept on this device for this account
    localStorage.removeItem(`thenwhat.letterDraft.${uid}`);
  } catch (err) {
    sessionStorage.removeItem(GOODBYE);
    throw err;
  } finally {
    deleting = false;
  }
}
