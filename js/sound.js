// Small synthesised sounds; no audio files.
import * as store from './store.js';
let ctx;
function tone(freq, at, len, type = 'sine', vol = .12, to = freq) {
  if (!store.get('sound')) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
  } catch {}
}
export const drop = () => tone(420, 0, .35, 'sine', .16, 90);
export const line = i => tone(520 / 1.16 ** i, 0, .16, 'triangle', .12);
export const wrong = () => tone(190, 0, .16, 'triangle', .13, 140);
export const tick = () => tone(900, 0, .04, 'square', .03);
export const land = () => { tone(98, 0, .5, 'sine', .25, 55); };
export const timeout = () => { tone(260, 0, .25, 'triangle', .12, 200); tone(190, .22, .4, 'triangle', .12, 110); };
export const gem = () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .09, .6, 'triangle', .13));
