/*
  Where goals are saved.

  For now: localStorage, a small key/value store the browser keeps for each
  website, on this device only. It only holds text, so we turn our data into
  JSON text when saving (JSON.stringify) and back when loading (JSON.parse).

  Every screen goes through these functions and never touches localStorage
  directly. In step 4 we swap the insides of this file for Firestore and the
  screens don't need to change much.
*/
import { SAMPLE_GOALS, CATEGORIES } from './goals.js';

const KEY = 'thenwhat.v1';

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data && Array.isArray(data.goals)) return { customCategories: [], ...data };
  } catch {
    // Broken or missing data: start fresh rather than crash.
  }
  return { goals: [], customCategories: [] };
}

let data = load();

function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
}

// ?sample in the URL fills an empty app with the sample goals, for testing.
if (new URLSearchParams(location.search).has('sample') && data.goals.length === 0) {
  data.goals = structuredClone(SAMPLE_GOALS);
  save();
}

export function getGoals() {
  return data.goals;
}

export function getGoal(id) {
  return data.goals.find((g) => g.id === id) || null;
}

export function addGoal(goal) {
  // crypto.randomUUID() makes a unique id like "3b241101-e2bb-4255-8caf-4136c566a962"
  const saved = { ...goal, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  data.goals.push(saved);
  rememberCategory(goal.category);
  save();
  return saved;
}

// Replaces the goal's fields (keeping its id and creation date), so if the
// kind changed, the old kind's fields don't linger.
export function updateGoal(id, changes) {
  data.goals = data.goals.map((g) => (g.id === id ? { id: g.id, createdAt: g.createdAt, ...changes } : g));
  rememberCategory(changes.category);
  save();
}

export function deleteGoal(id) {
  data.goals = data.goals.filter((g) => g.id !== id);
  save();
}

// Categories the user made themselves, so they show up in the list next time.
export function getCustomCategories() {
  return data.customCategories;
}

function rememberCategory(name) {
  if (name && !CATEGORIES[name] && !data.customCategories.includes(name)) {
    data.customCategories.push(name);
  }
}
