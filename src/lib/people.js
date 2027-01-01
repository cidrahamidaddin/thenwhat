/*
  Public profiles: your username and photo.

    people/{uid}        { name, nameKey, photo?, joinedAt, private? }   anyone signed in can read
    usernames/{key}     { uid }                                one per username

  Why two collections? Firestore can't say "no two documents may have the
  same name field". But it can say "you may only CREATE usernames/sara if
  it doesn't exist yet" (firestore.rules). So claiming a username means
  creating its document: if someone already has it, the server refuses,
  even if two people press Save at the same moment.

  Changing your username, in one batch (all of it, or none):
    create usernames/<new>, delete usernames/<old>, update people/{uid}.
*/
import { doc, getDoc, setDoc, deleteDoc, deleteField, writeBatch } from 'firebase/firestore';
import { db } from './firebase.js';
import { keyOf, tidy } from './username.js';

const personDoc = (uid) => doc(db, 'people', uid);
const nameDoc = (key) => doc(db, 'usernames', key);

// Is this username someone else's? (Asks the server.)
export async function isTaken(name, myUid) {
  const snap = await getDoc(nameDoc(keyOf(name)));
  return snap.exists() && snap.data().uid !== myUid;
}

// Whose username is this? (For shared links like #/@lina.) null if no one's.
export async function uidOf(name) {
  const snap = await getDoc(nameDoc(keyOf(name)));
  return snap.exists() ? snap.data().uid : null;
}

// One person's public card ({ name, photo, private }), read once. Works
// before signing in (shared links).
export async function personOnce(uid) {
  const snap = await getDoc(personDoc(uid));
  return snap.exists() ? snap.data() : null;
}

// Save your username and photo. `current` is your profile as it is now
// (null the first time). Rejects with code 'taken' if the name is taken.
export async function savePerson(uid, current, { name, photo }) {
  const key = keyOf(name);
  const batch = writeBatch(db);
  if (current?.nameKey !== key) {
    batch.set(nameDoc(key), { uid });
    if (current?.nameKey) batch.delete(nameDoc(current.nameKey));
  }
  const person = { name: tidy(name), nameKey: key, joinedAt: current?.joinedAt || new Date().toISOString() };
  if (photo) person.photo = photo;
  if (current?.private) person.private = true;
  if (Number.isInteger(current?.goalCount)) person.goalCount = current.goalCount;
  if (current?.banner) person.banner = current.banner;
  batch.set(personDoc(uid), person);
  try {
    await batch.commit();
  } catch (err) {
    // The rules refuse creating a username that already exists.
    if (err.code === 'permission-denied' && current?.nameKey !== key && await isTaken(name, uid)) {
      throw Object.assign(new Error('taken'), { code: 'taken' });
    }
    throw err;
  }
}

// Private account on or off. Only changes that one field.
// Your banner: a design ('p1'..'p6'), or null for none (banner.js).
export async function setBanner(uid, id) {
  await setDoc(personDoc(uid), { banner: id || deleteField() }, { merge: true });
  if (id !== 'custom') deleteDoc(doc(db, 'people', uid, 'banner', 'img')).catch(() => {});
}

// Your own photo as the banner: saved next to your profile, not in it.
export async function setBannerPhoto(uid, photo) {
  await setDoc(doc(db, 'people', uid, 'banner', 'img'), { data: photo });
  await setDoc(personDoc(uid), { banner: 'custom' }, { merge: true });
  bannerPhotos.set(uid, photo);
}

// Someone's banner photo, read once per visit.
const bannerPhotos = new Map();
export async function bannerPhoto(uid) {
  if (!bannerPhotos.has(uid)) {
    const snap = await getDoc(doc(db, 'people', uid, 'banner', 'img'));
    bannerPhotos.set(uid, snap.exists() ? snap.data().data : null);
  }
  return bannerPhotos.get(uid);
}

// A photo cut to the banner's shape (3 : 1) and shrunk to a JPEG of at
// most about 150 KB, as text, like the profile photo.
export async function shrinkBanner(file) {
  const img = await createImageBitmap(file);
  const W = 1200, H = 400;
  const scale = Math.max(W / img.width, H / img.height);
  const sw = W / scale, sh = H / scale;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  canvas.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
  img.close?.();
  for (const q of [0.8, 0.7, 0.6, 0.5, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= 200000) return url;
  }
  return canvas.toDataURL('image/jpeg', 0.3);
}

export function setPrivate(uid, on) {
  return setDoc(personDoc(uid), { private: on }, { merge: true });
}

// Shrink a photo to a small square JPEG, as text ("data:image/jpeg;base64,…")
// that fits in the profile document (about 10–20 KB). The middle of the
// photo is kept, like a profile picture crop.
export async function shrinkPhoto(file, size = 192) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  img.close?.();
  return canvas.toDataURL('image/jpeg', 0.82);
}
