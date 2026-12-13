/*
  Goals: the data shape, categories, and progress maths.

  A goal looks like this (the same shape will be stored in Firestore later):
  {
    id: 'g1',
    title: 'Read 12 books',
    kind: 'number' | 'steps' | 'yesno',
    category: 'Personal',
    why: 'optional line',
    // number goals
    current: 3, target: 12, unit: 'books',
    // step goals
    steps: [{ text: 'Join a gym', done: true }, ...],
  }
*/

// Built-in categories with a text color for each.
// These are darker than the soft palette on purpose: small text needs
// at least 4.5:1 contrast against the white card to be easy to read.
export const CATEGORIES = {
  'Academic': '#3D5A80',
  'Career': '#5B4A8B',
  'Health and fitness': '#3F7352',
  'Personal': '#A0482A',
  'Relationships': '#A23E5E',
  'Money': '#6F6220',
  'Religion': '#2F6F73',
  'Other': '#5A6472',
};

// Custom categories (made by the user) get a color picked from the list
// by a simple hash of the name, so the same name always gets the same color.
export function categoryColor(name) {
  if (CATEGORIES[name]) return CATEGORIES[name];
  const colors = Object.values(CATEGORIES);
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return colors[h % colors.length];
}

// 0..1 for number and step goals, null for yes/no goals.
export function progress(goal) {
  if (goal.kind === 'number') return goal.target > 0 ? Math.min(goal.current / goal.target, 1) : 0;
  if (goal.kind === 'steps') {
    if (!goal.steps.length) return 0;
    return goal.steps.filter((s) => s.done).length / goal.steps.length;
  }
  return null;
}

export const isComplete = (goal) => progress(goal) === 1;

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
