// Deals categories at random. None repeats until every one has been used.
import * as store from './store.js';
const cache = new Map();
let index = [], ready = null;

// The first version of tools/generate.py made poor lists, so anything it left behind is skipped until it is redone.
const STARTERS = new Set(['element', 'african-country', 'shakespeare', 'bone', 'cheese', 'dog-breed', 'has-keys', 'instrument', 'greek-myth', 'ball-sport']);
const list = async name => { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); };
// Stand-ins fill in for categories that have not been generated yet, and step aside once they have.
export async function loadIndex() {
  const [main, spare] = await Promise.all([list('index'), list('standins').catch(() => [])]);
  const good = main.filter(c => c.v >= 2 || STARTERS.has(c.id)), have = new Set(good.map(c => c.id));
  index = [...good, ...spare.filter(c => !have.has(c.id)).map(c => ({ ...c, spare: true }))];
  return index.length;
}
export function category(id) {
  if (!cache.has(id)) {
    const p = fetch(`data/${index.find(c => c.id === id)?.spare ? 'standins' : 'categories'}/${id}.json`).then(r => { if (!r.ok) throw new Error(id + ' ' + r.status); return r.json(); });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id);
}
// `seen` is this pass through the deck; `recent` is the last half-deck dealt, in order.
// Holding `recent` back means a reshuffle can never bring back something you only just had.
export function pick(ids, seen, recent, random = Math.random) {
  let left = ids.filter(id => !seen.includes(id));
  if (!left.length) left = ids;
  const fresh = left.filter(id => !recent.includes(id));
  if (fresh.length) left = fresh;
  return left[Math.floor(random() * left.length)];
}
export function after(ids, id, seen, recent) {
  seen = seen.filter(x => ids.includes(x));
  if (seen.length >= ids.length) seen = [];
  return { seen: [...seen, id], recent: [...recent.filter(x => x !== id), id].slice(-Math.max(1, Math.floor(ids.length / 2))) };
}
// Loads the next category ahead of time, so a round starts at once.
export function prepare() {
  if (!ready) {
    const id = pick(index.map(c => c.id), store.get('seen'), store.get('recent'));
    ready = category(id);
    ready.catch(() => { ready = null; });
  }
  return ready;
}
export async function deal() {
  const cat = await prepare();
  ready = null;
  store.set(after(index.map(c => c.id), cat.id, store.get('seen'), store.get('recent')));
  return cat;
}
