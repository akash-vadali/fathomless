// The sea: a paper-cut depth chart drawn on one canvas. World units are metres below the surface.
import { TIERS } from './tiers.js';

const RAMP = [[0, '#2f8f95'], [200, '#24788a'], [1000, '#1b5674'], [2500, '#1c3f63'], [4000, '#1d2b52'], [6000, '#1c1d42'], [10935, '#14122e'],
  [10936, '#4a2c33'], [12500, '#573233'], [22000, '#612b2c'], [35000, '#7a2c24'], [70000, '#9c371f'], [120000, '#7a2440'], [200000, '#4c1d4a']];
const MARKS = [[18, 'beginner divers turn back here'], [40, 'limit for recreational diving'], [200, 'sunlight runs out'], [443, 'Empire State Building, upside down'], [828, 'Burj Khalifa, upside down'],
  [1000, 'the midnight zone'], [1642, 'bottom of Lake Baikal'], [2992, 'deepest dive by a whale'], [3682, 'average depth of the ocean'], [4000, 'the abyss'], [4806, 'Mont Blanc, upside down'], [6000, 'the hadal zone'],
  [8336, 'deepest fish ever filmed'], [8849, 'Everest, upside down'], [10935, 'Challenger Deep, the sea floor'], [11400, 'you are now in rock'], [12262, 'deepest hole ever drilled'],
  [20000, 'nobody has a word for this part'], [35000, 'the crust gives way to mantle'], [50000, 'please return the bell when finished'], [100000, 'the edge of space, the wrong way']];

const cvs = document.getElementById('sea'), g = cvs.getContext('2d');
const still = matchMedia('(prefers-reduced-motion:reduce)');
let W = 0, H = 0, S = 1.4, depth = 0, fall = null, tag = null, lines = null, lit = -1, sparks = [], bubbles = [], onDepth = () => {};

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const RGB = RAMP.map(([d, c]) => [d, hex(c)]);
function water(d) {
  let i = RGB.findIndex(r => r[0] >= d);
  if (i < 0) return RGB.at(-1)[1];
  if (i === 0) return RGB[0][1];
  const [d0, a] = RGB[i - 1], [d1, b] = RGB[i], k = (d - d0) / (d1 - d0);
  return a.map((v, n) => v + (b[n] - v) * k);
}
const css = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`;
const mix = (c, t, k) => c.map((v, i) => v + (t[i] - v) * k);
const LIGHT = [251, 243, 223], INK = [12, 12, 28];
const rand = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function resize(w, h) {
  const r = Math.min(devicePixelRatio || 1, 2);
  if (cvs.width === Math.round(w * r) && cvs.height === Math.round(h * r)) return;
  W = w; H = h; S = Math.max(.9, Math.min(1.7, h / 560));
  cvs.width = Math.round(w * r); cvs.height = Math.round(h * r);
  g.setTransform(r, 0, 0, r, 0, 0);
}
export const setDepth = d => { depth = d; fall = tag = lines = null; };
export const watch = fn => { onDepth = fn; };

// Sinks the bell by `metres`, lighting each tier line it passes. Resolves on landing.
export function sink(metres, label, color, onLine) {
  const from = depth, i = TIERS.findIndex(t => t.metres === metres);
  lines = from; lit = -1; tag = { label, color };
  return new Promise(done => { fall = { from, to: from + metres, t0: performance.now(), ms: still.matches ? 400 : 1300 + metres * 2, last: i, onLine, done }; });
}
export function burst() {
  if (still.matches) return;
  for (let i = 0; i < 90; i++) { const a = Math.random() * 6.3, v = 60 + Math.random() * 320; sparks.push({ x: 0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: 3 + Math.random() * 6, c: ['#f4c23d', '#fbf3df', '#e2472b', '#2f8f95'][i % 4], life: 1.6 }); }
}
export function clearLines() { lines = tag = null; }

const bellY = () => H * (document.body.dataset.screen === 'home' ? .8 : .46);
const bellX = () => document.body.dataset.screen === 'home' ? (W > 900 ? W * .74 : W * .8) : W / 2;

// Creatures: flat silhouettes. Each is drawn around 0,0 facing right.
const beasts = {
  fish(s) { g.beginPath(); g.ellipse(0, 0, s, s * .45, 0, 0, 7); g.moveTo(-s * .8, 0); g.lineTo(-s * 1.6, -s * .5); g.lineTo(-s * 1.6, s * .5); g.fill(); },
  school(s) { for (let i = 0; i < 9; i++) { g.save(); g.translate((i % 3) * s * 2.1 + (i % 2) * 5, Math.floor(i / 3) * s * 1.1 - (i % 2) * 4); beasts.fish(s * .5); g.restore(); } },
  jelly(s, t) { g.beginPath(); g.arc(0, 0, s, Math.PI, 0); g.quadraticCurveTo(s * .5, s * .35, 0, s * .12); g.quadraticCurveTo(-s * .5, s * .35, -s, 0); g.fill(); g.lineWidth = s * .1; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * s * .32, s * .1); g.bezierCurveTo(i * s * .4 + Math.sin(t * 2 + i) * s * .3, s, i * s * .2, s * 1.5, i * s * .4 + Math.sin(t * 2 + i + 1) * s * .3, s * 2.2); g.stroke(); } },
  whale(s) { s *= 3.2; g.beginPath(); g.moveTo(s, 0); g.bezierCurveTo(s * .95, -s * .42, 0, -s * .4, -s * .85, -s * .04); g.lineTo(-s * 1.25, -s * .26); g.lineTo(-s * 1.12, s * .02); g.lineTo(-s * 1.25, s * .2); g.lineTo(-s * .85, s * .06); g.bezierCurveTo(-s * .3, s * .3, s * .8, s * .34, s, 0); g.fill(); },
  squid(s, t) { g.beginPath(); g.moveTo(s * 1.6, 0); g.lineTo(s * .9, -s * .6); g.quadraticCurveTo(0, -s * .45, -s * .3, -s * .25); g.lineTo(-s * .3, s * .25); g.quadraticCurveTo(0, s * .45, s * .9, s * .6); g.fill(); g.lineWidth = s * .13; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-s * .3, i * s * .1); g.quadraticCurveTo(-s * 1.1, i * s * .3 + Math.sin(t * 3 + i) * s * .2, -s * 1.9, i * s * .22); g.stroke(); } },
  angler(s, t) { g.beginPath(); g.ellipse(0, 0, s * 1.1, s * .8, 0, 0, 7); g.moveTo(-s * .9, 0); g.lineTo(-s * 1.7, -s * .5); g.lineTo(-s * 1.6, s * .5); g.fill(); g.lineWidth = s * .08; g.beginPath(); g.moveTo(s * .3, -s * .7); g.quadraticCurveTo(s * 1.1, -s * 1.6, s * 1.6, -s * .7); g.stroke(); g.fillStyle = '#f4c23d'; g.beginPath(); g.arc(s * 1.6, -s * .65, s * (.16 + .04 * Math.sin(t * 4)), 0, 7); g.fill(); },
  eel(s, t) { g.lineWidth = s * .28; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 24; i++) { const x = s * 2.4 - i * s * .2, y = Math.sin(i * .4 + t * 2) * s * .4; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.lineCap = 'butt'; },
  ammonite(s) { g.lineWidth = s * .3; g.beginPath(); for (let i = 0; i < 60; i++) { const r = s * 1.2 * (1 - i / 66), a = i * .24; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(r, 0); } g.stroke(); },
  crystal(s) { for (const [a, k] of [[-.5, .8], [0, 1.3], [.55, .9]]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-s * .25, s); g.lineTo(-s * .3, -s * k * .6); g.lineTo(0, -s * k); g.lineTo(s * .3, -s * k * .6); g.lineTo(s * .25, s); g.fill(); g.restore(); } },
  bone(s) { g.lineWidth = s * .35; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); for (const x of [-s, s]) for (const y of [-s * .22, s * .22]) { g.beginPath(); g.arc(x, y, s * .3, 0, 7); g.fill(); } },
};
const zone = d => d < 250 ? ['school', 'fish', 'school', 'jelly'] : d < 1000 ? ['whale', 'jelly', 'fish', 'squid', 'school'] : d < 4000 ? ['squid', 'angler', 'jelly', 'eel', 'whale'] : d < 10900 ? ['angler', 'eel', 'jelly', 'angler'] : ['ammonite', 'bone', 'crystal', 'crystal'];

function ship(y) {
  g.fillStyle = css(INK); g.save(); g.translate(bellX(), y); g.rotate(still.matches ? 0 : Math.sin(performance.now() / 1300) * .012);
  g.fillStyle = '#17233a'; g.beginPath(); g.moveTo(-150, -34); g.lineTo(96, -34); g.lineTo(76, 14); g.lineTo(-128, 14); g.fill();
  g.fillStyle = '#e2472b'; g.fillRect(-141, -14, 226, 7);
  g.fillStyle = '#fbf3df'; g.fillRect(-122, -74, 74, 40); g.fillRect(-108, -98, 44, 24);
  g.fillStyle = '#2f8f95'; for (const x of [-114, -94, -74]) g.fillRect(x, -64, 13, 12); g.fillRect(-100, -92, 28, 10);
  g.fillStyle = '#e2472b'; g.fillRect(-40, -84, 18, 50); g.fillStyle = '#17233a'; g.fillRect(-40, -84, 18, 10);
  g.strokeStyle = '#17233a'; g.lineWidth = 6; g.beginPath(); g.moveTo(58, -34); g.lineTo(0, -122); g.moveTo(22, -34); g.lineTo(0, -122); g.stroke(); g.restore();
}
function bell(x, y, t, dark) {
  const a = still.matches ? 0 : Math.sin(t * 1.4) * .05 + (fall ? Math.sin(t * 9) * .04 : 0);
  if (dark > 0) {
    const r = Math.min(W, H) * .5, l = g.createRadialGradient(x, y, 20, x, y, r);
    l.addColorStop(0, `rgba(255,226,140,${.34 * dark})`); l.addColorStop(1, 'rgba(255,226,140,0)'); g.fillStyle = l; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.strokeStyle = dark > .3 ? '#fbf3dfaa' : '#17233a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(bellX(), Math.max(-10, y - depth * S - 118)); g.lineTo(x, y - 42); g.stroke();
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = '#17233a'; g.fillRect(-7, -48, 14, 14);
  g.fillStyle = '#e2472b'; g.beginPath(); g.moveTo(-32, 30); g.lineTo(-32, -4); g.arc(0, -4, 32, Math.PI, 0); g.lineTo(32, 30); g.fill();
  g.fillStyle = '#c23a20'; g.beginPath(); g.moveTo(12, 30); g.lineTo(12, -33.6); g.arc(0, -4, 32, -1.19, 0); g.lineTo(32, 30); g.fill();
  g.fillStyle = '#8f2416'; g.fillRect(-38, 24, 76, 11); g.fillRect(-24, 35, 7, 9); g.fillRect(17, 35, 7, 9);
  g.fillStyle = '#fbf3df'; g.beginPath(); g.arc(0, -2, 17, 0, 7); g.fill(); g.fillStyle = '#f4c23d'; g.beginPath(); g.arc(0, -2, 12.5, 0, 7); g.fill();
  g.fillStyle = '#17233a'; g.beginPath(); g.arc(0, -3, 5, 0, 7); g.fill(); g.beginPath(); g.arc(0, 10.5, 9, Math.PI + .25, -.25); g.fill();
  g.restore();
}

let prev = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || !W) return;
  const t = still.matches ? 0 : now / 1000, dt = Math.min(.05, (now - prev) / 1000); prev = now;
  if (fall) {
    const k = Math.min(1, (now - fall.t0) / fall.ms), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
    depth = fall.from + (fall.to - fall.from) * e;
    while (lit < fall.last && depth >= lines + TIERS[lit + 1].metres - .5) { lit++; fall.onLine?.(lit); }
    if (!still.matches && Math.random() < .7) bubbles.push({ x: (Math.random() - .5) * 60, d: depth - 20 / S, r: 2 + Math.random() * 6, life: 1.8 });
    if (k === 1) { depth = fall.to; const f = fall; fall = null; f.done(); }
  }
  const by = bellY(), top = depth - by / S, y = d => (d - top) * S, bot = top + H / S;
  onDepth(depth, top);

  g.fillStyle = '#f4c23d'; g.fillRect(0, 0, W, H);
  if (top < 0) {
    g.fillStyle = '#fbe08a'; g.beginPath(); g.arc(W * .84, y(0) - Math.min(H * .5, 300), Math.min(W, H) * .16, 0, 7); g.fill();
    g.fillStyle = '#fbf3df'; for (let i = 0; i < 4; i++) { const cx = ((rand(i) * W * 1.4 + t * (4 + i)) % (W * 1.4)) - W * .2, cy = y(0) - 150 - i * 70, s = 22 + i * 5; g.beginPath(); g.arc(cx, cy, s, Math.PI, 0); g.arc(cx + s * 1.3, cy, s * .7, Math.PI, 0); g.arc(cx - s * 1.3, cy, s * .6, Math.PI, 0); g.fill(); }
    ship(y(0) + 4);
  }
  // Paper layers, one per 100 m, each with a cut wavy edge.
  const first = Math.max(0, Math.floor(top / 100) - 1);
  for (let b = first; b * 100 < bot + 40; b++) {
    const d = b * 100, amp = d === 0 ? 5 : 9 + rand(b) * 9, w = 90 + rand(b + 9) * 130, drift = d === 0 ? t * 26 : t * 3 * (b % 2 ? 1 : -1), rock = d > 10900;
    const edge = lift => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) { const q = (x + drift) / w + b * 2; g.lineTo(x, y(d) + lift + (rock ? (Math.abs(((x / w + b) % 1) - .5) - .25) * amp * 5 : Math.sin(q) * amp + Math.sin(q * 2.3) * amp * .3)); } g.lineTo(W, H); g.fill(); };
    if (d) { g.fillStyle = 'rgba(10,10,30,.16)'; edge(-6); }
    g.fillStyle = css(water(d + 50)); edge(0);
  }
  // Creatures, placed by a fixed pattern so the sea stays put as you pass.
  for (let c = Math.max(0, Math.floor((top - 80) / 130)); c * 130 < bot + 80; c++) {
    for (let k = 0; k < (W > 700 ? 3 : 2); k++) {
      const n = c * 7 + k, d = c * 130 + 35 + rand(n) * 90, kinds = zone(d), kind = kinds[Math.floor(rand(n + .3) * kinds.length)];
      if (rand(n + .6) < .25) continue;
      const rock = d > 10900, dir = rand(n + .2) < .5 ? 1 : -1, span = W + 360, s = 11 + rand(n + .8) * 13;
      const x = rock ? rand(n + .4) * W : ((rand(n + .4) * span + dir * t * (5 + rand(n + .5) * 14)) % span + span) % span - 180;
      const base = water(d), tone = mix(base, d > 700 ? LIGHT : INK, d > 700 ? .16 : .2);
      g.save(); g.translate(x, y(d)); if (rock) g.rotate(rand(n + .1) * 6); else g.scale(dir, 1); g.fillStyle = g.strokeStyle = css(tone); beasts[kind](s, t + n); g.restore();
    }
  }
  // Depth ruler and chart notes.
  g.textBaseline = 'middle'; g.textAlign = 'right'; g.font = '600 13px Archivo,sans-serif'; g.lineWidth = 2;
  for (let d = Math.max(0, Math.ceil(top / 50) * 50); d < bot; d += 50) {
    const big = d % 100 === 0; g.strokeStyle = g.fillStyle = 'rgba(251,243,223,.6)';
    g.beginPath(); g.moveTo(W, y(d)); g.lineTo(W - (big ? 14 : 7), y(d)); g.stroke();
    if (big && d) g.fillText(d.toLocaleString('en'), W - 19, y(d));
  }
  g.textAlign = 'left'; g.font = 'italic 600 17px Vollkorn,Georgia,serif'; g.fillStyle = 'rgba(251,243,223,.82)';
  const resting = document.body.dataset.screen === 'result', narrow = W < 900;
  for (const [d, text] of MARKS) {
    const ty = y(d) + 14;
    if (ty < 78 || ty > H + 20 || (narrow && (Math.abs(ty - by) < 100 || (resting && ty > by)))) continue; // keep clear of the counters, bell and result
    g.fillText(text, Math.max(14, W / 2 - 560), ty);
  }
  // Tier lines for this round.
  if (lines !== null) TIERS.forEach((r, i) => {
    const ly = y(lines + r.metres), on = i <= lit, half = Math.min(W / 2 - 52, 330);
    if (ly < -20 || ly > H + 20 || (resting && !on)) return;
    g.strokeStyle = g.fillStyle = on ? r.color : 'rgba(251,243,223,.45)'; g.lineWidth = on ? 4 : 2; g.setLineDash([12, 8]);
    g.beginPath(); g.moveTo(W / 2 - half, ly); g.lineTo(W / 2 + half, ly); g.stroke(); g.setLineDash([]);
    if (resting && narrow && i === lit) return; // the banner names it
    g.textAlign = 'right'; g.font = '800 14px Archivo,sans-serif'; g.fillText(`${r.name}  ${r.points}`, W / 2 + half, ly - 12);
  });
  bubbles = bubbles.filter(b => (b.life -= dt) > 0);
  g.strokeStyle = 'rgba(251,243,223,.7)'; g.lineWidth = 2;
  for (const b of bubbles) { b.d -= dt * 40; g.beginPath(); g.arc(bellX() + b.x, y(b.d), b.r, 0, 7); g.stroke(); }
  bell(bellX(), by, now / 1000, Math.min(1, Math.max(0, (depth - 500) / 1500)));
  if (tag && fall) {
    g.font = '800 19px Archivo,sans-serif'; g.textAlign = 'center';
    let s = tag.label; while (g.measureText(s).width > W - 70 && s.length > 4) s = s.slice(0, -2).trimEnd() + '…';
    const w = g.measureText(s).width + 32; g.fillStyle = '#fbf3df'; g.beginPath(); g.roundRect(W / 2 - w / 2, by + 56, w, 40, 8); g.fill();
    g.fillStyle = '#17233a'; g.fillText(s, W / 2, by + 77);
  }
  sparks = sparks.filter(p => (p.life -= dt) > 0);
  for (const p of sparks) { p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = Math.min(1, p.life); g.fillStyle = p.c; g.fillRect(W / 2 + p.x, by + p.y, p.r, p.r); g.globalAlpha = 1; }
}
requestAnimationFrame(frame);
