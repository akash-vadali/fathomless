// Animation is on unless the system asks for less, and the player's own choice beats the system's.
import * as store from './store.js';
const system = matchMedia('(prefers-reduced-motion:reduce)');
export let still = false;
export function apply() { still = store.get('motion') === null ? system.matches : !store.get('motion'); document.body.classList.toggle('calm', still); }
export function toggle() { store.set({ motion: still }); apply(); }
system.addEventListener?.('change', apply);
apply();
