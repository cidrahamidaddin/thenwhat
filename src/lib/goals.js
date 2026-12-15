/*
  Goals: the data shape, categories, and progress maths.

  A goal looks like this (the same shape will be stored in Firestore later):
  {
    id: 'g1',
    title: 'Read 12 books',
    kind: 'number' | 'steps' | 'yesno',
    achieved: true,              (yes/no goals only)
    category: 'Personal',
    why: 'optional line',
    // number goals
    current: 3, target: 12, unit: 'books',
    // step goals
    steps: [{ text: 'Join a gym', done: true }, ...],
  }
*/

// Built-in categories. Each maps to a CSS variable in tokens.css that has
// a light-mode and a dark-mode color (both 4.5:1+ contrast on the card).
export const CATEGORIES = {
  'Academic': 'academic',
  'Career': 'career',
  'Health and fitness': 'health',
  'Personal': 'personal',
  'Relationships': 'relationships',
  'Money': 'money',
  'Religion': 'religion',
  'Other': 'other',
};

// Returns a CSS color like "var(--cat-personal)".
// Custom categories (made by the user) get one of the same colors, picked by
// a simple hash of the name, so the same name always gets the same color.
export function categorySlug(name) {
  const slugs = Object.values(CATEGORIES);
  let slug = CATEGORIES[name];
  if (!slug) {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    slug = slugs[h % slugs.length];
  }
  return slug;
}

export const categoryColor = (name) => `var(--cat-${categorySlug(name)})`;

// 0..1 for number and step goals, null for yes/no goals.
export function progress(goal) {
  if (goal.kind === 'number') return goal.target > 0 ? Math.min(goal.current / goal.target, 1) : 0;
  if (goal.kind === 'steps') {
    if (!goal.steps.length) return 0;
    return goal.steps.filter((s) => s.done).length / goal.steps.length;
  }
  return null;
}

// A yes/no goal is complete once you tick "I achieved this" (any time of year).
export const isComplete = (goal) => (goal.kind === 'yesno' ? goal.achieved === true : progress(goal) === 1);

// Sample goals from the sketch, used until sign-in and Firestore exist.
export const SAMPLE_GOALS = [
  { id: 'g1', title: 'Read 12 books', kind: 'number', category: 'Personal', current: 3, target: 12, unit: 'books' },
  {
    id: 'g2', title: 'Get fit', kind: 'steps', category: 'Health and fitness',
    steps: [
      { text: 'Join a gym', done: true },
      { text: 'Buy running shoes', done: true },
      { text: 'Work out 3x a week', done: false },
      { text: 'Run a 5K', done: false },
      { text: 'Run a 10K', done: false },
    ],
  },
  { id: 'g3', title: 'Keep my 5.0 GPA', kind: 'yesno', category: 'Academic' },
  { id: 'g4', title: 'Cook 5 new dishes', kind: 'number', category: 'Personal', current: 1, target: 5, unit: 'dishes' },
];

// ---- When can a goal be deleted? -------------------------------------------
// Mid-year, goals are meant to be kept (in December you can "let go" of any
// goal in the review). Deleting is allowed:
//  - before 2027 starts, while goals are being set up
//  - within 7 days of adding a goal, to fix mistakes like a duplicate
//  - all of June, the halfway point ("Halfway there. Still want these goals?")
export const DELETE_GRACE_DAYS = 7;
const JUNE = 5; // JavaScript months start at 0

export function canDelete(goal, today) {
  if (today.getFullYear() < 2027) return true;
  if (today.getFullYear() === 2027 && today.getMonth() === JUNE) return true;
  if (goal.createdAt) {
    const ageDays = (today - new Date(goal.createdAt)) / 86_400_000;
    if (ageDays >= 0 && ageDays < DELETE_GRACE_DAYS) return true;
  }
  return false;
}
