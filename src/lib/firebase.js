/*
  Connects the app to Firebase.

  The config below only says WHICH Firebase project to talk to. It isn't a
  password: every Firebase website ships it in its code. The data is
  protected by firestore.rules, which Google checks on its servers.
*/
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import {
  initializeFirestore, connectFirestoreEmulator,
  persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCc1YCER9EAJO3Vfklm0kz7Wt0d99tzLPs',
  authDomain: 'thenwhat-4305e.firebaseapp.com',
  projectId: 'thenwhat-4305e',
  storageBucket: 'thenwhat-4305e.firebasestorage.app',
  messagingSenderId: '180318210819',
  appId: '1:180318210819:web:cd01e5f84adff94193f736',
};

// Once the app is hosted on Firebase (thenwhat.web.app), sign-in should
// go through that same address. On iPhone, Safari blocks the sign-in from
// handing back the account if it comes from a different site.
const HOSTING_DOMAINS = [
  'thenwhat.web.app', 'thenwhat.firebaseapp.com',             // the app's address
  'thenwhat-4305e.web.app', 'thenwhat-4305e.firebaseapp.com', // the project's first, default address
];
if (HOSTING_DOMAINS.includes(location.hostname)) firebaseConfig.authDomain = location.hostname;

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// persistentLocalCache keeps a copy of your data on the phone, so the app
// opens instantly and works offline; changes sync when you're back online.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// ?emulator in the URL (on this computer only) uses the Firebase Emulator
// Suite: a pretend Firebase running locally, for testing without touching
// the real project.
export const usingEmulator =
  ['localhost', '127.0.0.1'].includes(location.hostname) &&
  new URLSearchParams(location.search).has('emulator');

if (usingEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
