/*
  Usernames: what's allowed, and how two usernames are compared.

  A username can be written in any language: letters (English, Arabic,
  anything), numbers, spaces, and _ . -  No emoji or other symbols.
  3 to 20 characters.

  Two usernames that differ only in capitals or spacing count as the same
  ("Sara K" and "sara  k"), so nobody can pretend to be someone else that
  way. That comparable form is the "key"; the database keeps one document
  per key, which is how it knows a username is taken.

  Words nobody should have in their name are checked here, before saving.
  A word list can't catch every trick, so the Report button (coming in a
  later step) covers what slips through.
*/

export const MIN = 3;
export const MAX = 20;

// Characters, counted the way people count them (an emoji-free name, so
// each code point is one letter, except Arabic marks, which we allow).
const length = (s) => [...s].length;

// Letters (\p{L}) and their marks (\p{M}, e.g. Arabic vowel marks) in any
// language, numbers (\p{N}), space, _ . -
const ALLOWED = /^[\p{L}\p{M}\p{N}_. -]+$/u;

// Tidy what was typed: no spaces at the ends, no double spaces.
export const tidy = (name) => name.normalize('NFKC').trim().replace(/\s+/g, ' ');

// The comparable form: lower case, tidy. Used as the database document id.
export const keyOf = (name) => tidy(name).toLowerCase();

// Returns null if the name is fine, or the i18n key of what's wrong.
export function problemWith(name) {
  const n = tidy(name);
  if (length(n) < MIN) return 'nameTooShort';
  if (length(n) > MAX) return 'nameTooLong';
  if (!ALLOWED.test(n)) return 'nameBadChars';
  if (!/[\p{L}\p{N}]/u.test(n)) return 'nameBadChars'; // not only dots and dashes
  if (isRude(n) || RESERVED.has(squash(n))) return 'nameNotAllowed';
  return null;
}

// ---- The word filter ------------------------------------------------------------

// Names that would look official.
const RESERVED = new Set(['admin', 'administrator', 'thenwhat', 'support', 'moderator', 'official', 'وبعدين']);

// Make tricks look like the plain word: f.u_c-k, sh1t, fvck, and Arabic
// written with or without vowel marks or a stretched line. With `collapse`,
// repeated letters count once (fuuuck → fuck).
function squash(s, collapse = true) {
  const flat = s.toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')      // é → e
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')            // Arabic marks, tatweel
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[0134578@$]/g, (c) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's' })[c])
    .replace(/[\s_.-]+/g, '');
  return collapse ? flat.replace(/(.)\1+/g, '$1') : flat;
}

// Rude wherever they appear in a name. Written with repeated letters
// counted once (that's how names are compared to them).
const ANYWHERE = [
  'fuck', 'fuk', 'fck', 'fvck', 'shit', 'bitch', 'cunt', 'pusy', 'whore', 'slut', 'bastard',
  'ashole', 'niga', 'retard', 'porn', 'nazi', 'hitler', 'wank', 'twat', 'bolock', 'jerkof',
  'blowjob', 'dildo', 'penis', 'vagina', 'horny', 'nude', 'kilyourself',
  'طيز', 'شرموط', 'قحب', 'منيوك', 'متناك', 'عاهر', 'لوطي', 'خنزير', 'زبال', 'ممحون', 'سكس', 'بزاز',
];
// Short words that are only rude on their own: "ass" but not "class",
// "rape" but not "grape", "خول" but not the name "خولة".
const WHOLE = [
  'ass', 'arse', 'tit', 'tits', 'hoe', 'cum', 'fag', 'sex', 'dick', 'cock', 'rape', 'kys', 'niger',
  'كس', 'زب', 'نيك', 'كلب', 'زاني', 'خول', 'حمار', 'وسخ', 'تفو',
].map((w) => squash(w, false));

function isRude(name) {
  if (ANYWHERE.some((w) => squash(name).includes(w))) return true;
  return name.split(/[\s_.-]+/).some((word) => WHOLE.includes(squash(word, false)));
}
