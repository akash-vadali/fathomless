// Synthesised sounds; no audio files.
import * as store from './store.js';
let ctx, out, wind;
function audio() {
  if (!store.get('sound')) return null;
  try {
    if (!ctx) { ctx = new AudioContext(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}
function tone(freq, at, len, type = 'sine', vol = .12, to = freq) {
  if (!audio()) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function noise(len) {
  const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}
function splash(vol, from, to, len) {
  if (!audio()) return;
  const s = noise(len), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
  f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  s.connect(f).connect(g).connect(out); s.start();
}
// Rushing water for the whole fall, louder and brighter in the fast middle.
export function dive(seconds) {
  tone(500, 0, .3, 'square', .05, 120); splash(.35, 3000, 200, .5);
  if (!audio()) return;
  wind = noise(seconds); const f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
  f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(160, t); f.frequency.linearRampToValueAtTime(760, t + seconds / 2); f.frequency.linearRampToValueAtTime(110, t + seconds);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.2, t + seconds / 2); g.gain.linearRampToValueAtTime(.0001, t + seconds);
  wind.connect(f).connect(g).connect(out); wind.start();
}
const STEPS = [392, 440, 523, 659, 784, 1047];
export const line = i => { tone(STEPS[i], 0, .35, 'square', .05); tone(STEPS[i] * 2, .03, .3, 'sine', .07); };
export function land(i) { // bigger thump and a fuller chord the deeper you landed
  tone(120 - i * 8, 0, .5 + i * .12, 'sine', .4, 34); splash(.3 + i * .05, 1400, 80, .35 + i * .1);
  const root = STEPS[Math.min(i, 5)] / 2; [1, 1.25, 1.5, 2].slice(0, 2 + Math.ceil(i / 2)).forEach((k, n) => tone(root * k, .05 + n * .055, .5 + i * .08, 'triangle', .09));
}
export const gem = () => { land(5); [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => { tone(f, .25 + i * .075, .7, 'square', .045); tone(f, .25 + i * .075, .9, 'triangle', .09); }); };
export const count = k => tone(700 + k * 500, 0, .03, 'square', .025);
export const wrong = () => { tone(196, 0, .11, 'square', .06); tone(147, .1, .16, 'square', .06); };
export const tick = () => tone(1100, 0, .04, 'square', .035);
export const timeout = () => { tone(330, 0, .2, 'square', .06, 260); tone(220, .2, .5, 'square', .06, 90); };
export const press = () => tone(600, 0, .06, 'square', .04, 900);
export const key = () => tone(900 + Math.random() * 500, 0, .035, 'sine', .035, 1700);
export const surface = () => { splash(.22, 500, 2600, 2.6); tone(180, .1, 2.4, 'sine', .08, 70); };
