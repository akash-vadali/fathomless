// Everything saved in this browser. Works, without saving, when storage is blocked.
const KEY = 'fathomless.v1';
const blank = { seen: [], recent: [], best: null, best7: null, dive: null, sound: true, qwen: false, qwenTrying: false, motion: null };
let state = { ...blank };
try { state = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
export const get = k => state[k];
export function set(patch) {
  Object.assign(state, patch);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}
