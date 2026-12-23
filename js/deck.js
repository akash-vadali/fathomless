// Deals categories at random. None repeats until every one has been used.
import * as store from './store.js';
const cache = new Map();
let index = [], ready = null;

export async function loadIndex() {
  const r = await fetch('data/index.json');
  if (!r.ok) throw new Error('index ' + r.status);
  index = await r.json();
  return index.length;
}
export function category(id) {
  if (!cache.has(id)) {
    const p = fetch(`data/categories/${id}.json`).then(r => { if (!r.ok) throw new Error(id + ' ' + r.status); return r.json(); });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id);
}
export function pick(ids, seen, last, random = Math.random) {
  let left = ids.filter(id => !seen.includes(id));
  if (!left.length) left = ids.length > 1 ? ids.filter(id => id !== last) : ids;
  return left[Math.floor(random() * left.length)];
}
// Loads the next category ahead of time, so a round starts at once.
export function prepare() {
  if (!ready) {
    const id = pick(index.map(c => c.id), store.get('seen'), store.get('last'));
    ready = category(id);
    ready.catch(() => { ready = null; });
  }
  return ready;
}
export async function deal() {
  const cat = await prepare();
  ready = null;
  let seen = store.get('seen').filter(id => index.some(c => c.id === id));
  if (seen.length >= index.length) seen = [];
  store.set({ seen: [...seen, cat.id], last: cat.id });
  return cat;
}
