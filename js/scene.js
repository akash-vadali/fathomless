// The sea. World units are metres; S pixels to a metre. Everything on the canvas is pixel art at P screen pixels per dot.
import { TIERS } from './tiers.js';
import { sprite, plant } from './sprites.js';

const P = 3, S = 2;
const RAMP = [[0, '#2b9a94'], [120, '#1f7c86'], [300, '#1b5a74'], [450, '#1b3d60'], [620, '#1a2748'], [1000, '#151836'], [2500, '#100f28'], [5000, '#0c0a20'], [10935, '#060512'],
  [10936, '#24121a'], [12500, '#2c141a'], [22000, '#331216'], [35000, '#451512'], [70000, '#54210c'], [120000, '#3a0f30'], [200000, '#170b2c']];
const MARKS = [[45, 'as deep as holiday divers go'], [200, 'sunlight runs out'], [390, 'nobody free-dives past here'], [443, 'empire state building, upside down'], [700, 'pressure: 71x the surface'], [828, 'burj khalifa, upside down'],
  [1000, 'THE MIDNIGHT ZONE'], [1642, 'the bottom of lake baikal'], [2250, 'giant hot vents smoke here'], [2992, 'deepest whale dive on record'], [3682, 'average depth of the ocean'], [4000, 'THE ABYSS'], [4806, 'mont blanc, upside down'], [6000, 'THE HADAL ZONE'],
  [7200, 'fewer people have been here than space'], [8336, 'deepest fish ever filmed'], [8849, 'everest, upside down'], [10935, 'THE SEA FLOOR. KEEP GOING'], [11500, 'you are now in rock'], [12262, 'deepest hole ever drilled'],
  [16000, 'no map covers this part'], [20000, 'the fish have stopped asking'], [27000, 'it is getting warm'], [35000, 'THE MANTLE'], [50000, 'how are you still going'], [75000, 'please return the ocean when finished'], [100000, 'THE EDGE OF SPACE, THE WRONG WAY']];
const cvs = document.getElementById('sea'), g = cvs.getContext('2d'), low = document.createElement('canvas'), lg = low.getContext('2d');
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
let W = 0, H = 0, askY = 200, depth = 0, anchor = null, vel = 0, fall = null, tag = null, lines = null, lit = [], landed = null, shake = 0, onFrame = () => {};
let bits = [], bubbles = [], ink = [], rings = [];
const pal = { x: 0, y: 0, vx: 0, vy: 0, face: 1 };

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), RGB = RAMP.map(([d, c]) => [d, hex(c)]);
function water(d) {
  let i = RGB.findIndex(r => r[0] >= d);
  if (i < 0) return RGB.at(-1)[1]; if (i === 0) return RGB[0][1];
  const [d0, a] = RGB[i - 1], [d1, b] = RGB[i], k = (d - d0) / (d1 - d0);
  return a.map((v, n) => v + (b[n] - v) * k);
}
const mix = (c, t, k) => c.map((v, i) => v + (t[i] - v) * k), css = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const rgba = (h, a) => `rgba(${hex(h)},${a})`, rand = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }, R = Math.random;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mode = () => document.body.dataset.screen;
const target = () => mode() === 'home' ? H * .6 : mode() === 'ask' ? askY : H * landAt();
const landAt = () => H < 560 ? .4 : .47;
export const landY = () => H * landAt();

export function resize(w, h, card) {
  askY = card;
  const r = Math.min(devicePixelRatio || 1, 2), cw = Math.round(w * r), ch = Math.round(h * r);
  if (cvs.width !== cw || cvs.height !== ch) { cvs.width = cw; cvs.height = ch; low.width = Math.ceil(w / P) + 1; low.height = Math.ceil(h / P) + 2; }
  W = w; H = h; g.setTransform(r, 0, 0, r, 0, 0); g.imageSmoothingEnabled = false;
  if (anchor === null) { anchor = target(); pal.x = w * .15; pal.y = h * .75; }
}
export function setDepth(d) { depth = d; fall = tag = lines = landed = null; anchor = target(); bits = []; ink = []; bubbles = []; rings = []; }
export const watch = fn => { onFrame = fn; };
export function clearLines() { lines = tag = landed = null; }

// How long each fall takes, and the held breath on the line before the answer breaks.
const DUR = { 100: 4000, 150: 4100, 300: 4300, 600: 5000, 850: 6000, 1000: 7000 }, HUSH = 320;
export const seconds = metres => (still ? 400 : DUR[metres]) / 1000; // the rush of water fades out before the hush
export function sink(metres, label, color, cardHeight, onLine) {
  lines = depth; lit = []; landed = null;
  tag = { label: `“${label}”`, color, off: cardHeight, x: 0, a: 0, t0: performance.now() };
  splash(W / 2, anchor + cardHeight + 10, color, 26, 240); shake = still ? 0 : 5;
  for (let i = 0; i < 16; i++) bubbles.push(bub((R() - .5) * 120, R() * 60));
  const last = TIERS.findIndex(t => t.metres === metres);
  return new Promise(done => { fall = { from: depth, to: depth + metres, t0: performance.now(), ms: seconds(metres) * 1000, last, onLine, done, off: tag.off }; });
}
const bub = (x, up) => ({ x, d: depth - up / S, r: 1 + Math.floor(R() * 3), v: 30 + R() * 60, w: R() * 7, life: 1.6 + R() * 1.6 });
function splash(x, y, color, n, v) { if (!still) for (let i = 0; i < n; i++) { const a = R() * 6.3, q = v * (.25 + R()); bits.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q * .8, s: P * (1 + Math.floor(R() * 2.4)), c: R() < .22 ? '#ffffff' : color, life: .5 + R() * .8, max: 1.3, grav: 160 }); } }

// Landing: the tag shatters, a ring goes out, the water shakes.
export function land(t, i) {
  const x = W / 2, y = landY(), w = tag?.w || 160;
  landed = { t, i, t0: performance.now() };
  if (!still) {
    shake = 6 + i * 3.4;
    for (let k = 0; k < 40 + i * 14; k++) { const px = (R() - .5) * w; bits.push({ x: x + px, y: y + 22 + (R() - .5) * 30, vx: px * 1.9 + (R() - .5) * 150, vy: -R() * (170 + i * 34) + 30, s: P * (1 + Math.floor(R() * 3)), c: R() < .2 ? '#ffffff' : R() < .4 ? '#2a1f47' : t.color, life: 1 + R() * 1.7, max: 2.7, grav: 150 }); }
    for (let k = 0; k <= (i > 3 ? 2 : i > 1 ? 1 : 0); k++) rings.push({ r: 10, v: 430 - k * 90, c: t.color, life: 1.25, wait: k * .2 });
    for (let k = 0; k < 14 + i * 6; k++) bubbles.push(bub((R() - .5) * w * 1.3, R() * 30));
    if (t.id === 'gem') for (let k = 0; k < 130; k++) bits.push({ x: R() * W, y: -20 - R() * H * .9, vx: (R() - .5) * 30, vy: 130 + R() * 160, s: P * (1 + Math.floor(R() * 2)), c: ['#ffe14a', '#ffb04d', '#6df2c4', '#ffffff', '#b98cff'][k % 5], life: 3 + R() * 2.5, max: 9, grav: 0, flip: R() * 7 });
  }
  ink.forEach(p => { p.life *= .35; }); pal.vy -= 420;
  tag = null;
}

function draw(img, x, y, k = P, flip = false, alpha = 1, rot = 0) {
  g.save(); g.globalAlpha *= alpha; g.translate(Math.round(x), Math.round(y)); if (rot) g.rotate(rot); if (flip) g.scale(-1, 1);
  g.drawImage(img, Math.round(-img.width * k / 2), Math.round(-img.height * k / 2), img.width * k, img.height * k); g.restore();
}
function glow(x, y, r, color, a) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(color, a)); q.addColorStop(1, rgba(color, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
function notched(x, y, w, h, c = 4) { g.beginPath(); for (const [a, b] of [[2 * c, 0], [w - 2 * c, 0], [w - 2 * c, c], [w - c, c], [w - c, 2 * c], [w, 2 * c], [w, h - 2 * c], [w - c, h - 2 * c], [w - c, h - c], [w - 2 * c, h - c], [w - 2 * c, h], [2 * c, h], [2 * c, h - c], [c, h - c], [c, h - 2 * c], [0, h - 2 * c], [0, 2 * c], [c, 2 * c], [c, c], [2 * c, c]]) g.lineTo(x + a, y + b); g.closePath(); }
const text = (s, x, y, size, color, align = 'left', blur = 0) => { g.font = `${size}px Px,monospace`; g.textAlign = align; g.fillStyle = color; g.shadowColor = color; g.shadowBlur = blur; g.fillText(s, x, y); g.shadowBlur = 0; };

// Water: every row of dots takes its colour from its depth, with ordered dithering between steps.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
let img = null, buf = null;
function sea(topPx, t) {
  const w = low.width, h = low.height, r0 = Math.floor(topPx / P), off = -(topPx - r0 * P);
  if (!img || img.width !== w || img.height !== h) { img = lg.createImageData(w, h); buf = new Uint32Array(img.data.buffer); }
  for (let y = 0; y < h; y++) {
    const row = r0 + y, d = row * P / S;
    if (row < -5) { buf.fill(0, y * w, y * w + w); continue; }
    const q = Math.max(0, d), a = water(Math.floor(q / 26) * 26), b = water(Math.floor(q / 26) * 26 + 26), f = (q / 26 % 1) * 16;
    const A = 0xff000000 | a[2] << 16 | a[1] << 8 | a[0], B = 0xff000000 | b[2] << 16 | b[1] << 8 | b[0], by = ((row % 4) + 4) % 4 * 4;
    for (let x = 0; x < w; x++) buf[y * w + x] = f > BAYER[by + (x & 3)] ? B : A;
    if (row < 6) for (let x = 0; x < w; x++) { const s = Math.round(Math.sin(x / 26 + t * .9) * 2 + Math.sin(x / 11 - t * 1.3)); if (row < s) buf[y * w + x] = 0; else if (row < s + 1) buf[y * w + x] = 0xffb8e8ff; else if (row < s + 3) buf[y * w + x] = 0xffb4c862; }
  }
  lg.putImageData(img, 0, 0); g.drawImage(low, 0, off, w * P, h * P);
}
const zone = d => d < 380 ? ['fish', 'tiny', 'tiny', 'tiny', 'fish', 'jelly'] : d < 1100 ? ['whale', 'fish', 'jelly', 'shark', 'tiny'] : d < 10800 ? ['angler', 'jelly', 'angler', 'tiny', 'whale'] : ['ammonite', 'crystal', 'bone', 'crystal'];

let prev = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || !W) return;
  const dt = Math.min(.05, (now - prev) / 1000), t = still ? 0 : now / 1000, m = mode(); prev = now;
  const d0 = depth;
  if (fall) {
    const k0 = clamp((now - fall.t0) / fall.ms), k = k0 + .2 * k0 * (1 - k0), p = fall.to - fall.from < 200 ? 2.3 : 3, e = // speeds up a little sooner than it slows, so the last metres drift
      k < .5 ? 2 ** (p - 1) * k ** p : 1 - (2 - 2 * k) ** p / 2;
    depth = fall.from + (fall.to - fall.from) * e;
    // The answer clings to the bottom of the card, then slips free as the gap between them opens.
    const free = Math.min(fall.off * 1.3, (fall.to - fall.from) * S);
    tag.off = fall.off * (1 - clamp((depth - fall.from) * S / Math.max(1, free)));
    anchor += (landY() - anchor) * Math.min(1, dt * Math.min(3.4, (now - fall.t0) / 260));
    while (lit.length < fall.last + (now - fall.t0 >= fall.ms + HUSH) && depth >= lines + TIERS[lit.length].metres) { // the last line is lit by the landing
      const i = lit.length; lit.push(now); fall.onLine?.(i);
      if (!still) { shake = Math.max(shake, 2.5 + i * .7); const y = anchor + tag.off; for (let n = 0; n < 26; n++) bits.push({ x: W / 2 + (R() - .5) * Math.min(W, 560), y: y + (R() - .5) * 6, vx: (R() - .5) * 60, vy: -40 - R() * 150, s: P, c: TIERS[i].color, life: .3 + R() * .5, max: .8, grav: 0 }); }
    }
    if (k0 === 1) { depth = fall.to; if (still || now - fall.t0 > fall.ms + HUSH) { anchor = landY(); const f = fall; fall = null; f.done(); } else if (!still) shake = Math.max(shake, .5 + (now - fall.t0 - fall.ms) / HUSH * 2.2); }
  } else anchor += (target() - anchor) * (still ? 1 : 1 - Math.exp(-dt * 3.2));
  vel += ((dt ? (depth - d0) / dt : 0) - vel) * .3;
  shake *= Math.exp(-dt * 5);
  const sx = shake > .3 ? (R() - .5) * shake * 2 : 0, sy = shake > .3 ? (R() - .5) * shake * 2 : 0;
  const y = d => anchor + (d - depth) * S, top = depth - anchor / S, bot = top + H / S, cx = W / 2, fy = anchor + (tag?.off || 0);
  onFrame(depth, y(lines ?? depth), fall !== null);

  g.clearRect(0, 0, W, H); g.save(); g.translate(sx, sy); g.textBaseline = 'middle';
  if (top < 4) { // sky
    const h = y(0), q = g.createLinearGradient(0, h - 620, 0, h); q.addColorStop(0, '#7b4a94'); q.addColorStop(.45, '#e8766a'); q.addColorStop(.8, '#ffb36b'); q.addColorStop(1, '#ffdf9e'); g.fillStyle = q; g.fillRect(-20, -20, W + 40, h + 40);
    const sunx = W * .7, suny = h - 6, u = clamp(W / 90, 6, 11); glow(sunx, suny, u * 34, '#fff0b0', .75); // a big sun going down
    for (let r = -14; r <= 2; r++) { const hw = Math.round(Math.sqrt(210 - r * r)); g.fillStyle = r < -9 ? '#fff6cf' : r < -4 ? '#ffe9a0' : '#ffd67a'; g.fillRect(sunx - hw * u, suny + r * u, hw * 2 * u, r > -8 && r % 3 === 0 ? u * .55 : u + .5); }
    for (let i = 0; i < 6; i++) { const c = sprite(i % 2 ? 'cloud1' : 'cloud2', i % 3 ? '#ffc79a' : '#f79a86'), k = 5 + (i % 3) * 2, span = W + 400, x = ((rand(i + 2) * span + t * (3 + i)) % span) - 200; draw(c, x, h - 170 - rand(i + 40) * Math.max(120, H * .42), k, false, .8); }
    draw(sprite('ship'), m === 'home' ? W * .3 : cx - Math.min(W * .3, 330), h - 15 + Math.sin(t * 1.1) * 2, W < 600 ? 3 : 4, false, 1, Math.sin(t * .8) * .012);
  }
  sea(top * S, t);
  if (top < 420) { // light shafts
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { const x = W * (.08 + i * .17) + Math.sin(t * .25 + i * 2) * 26, w = 34 + rand(i) * 60, a = (.028 + .014 * Math.sin(t * .6 + i * 1.7)); const q = g.createLinearGradient(0, y(5), 0, y(400)); q.addColorStop(0, `rgba(255,225,170,${a})`); q.addColorStop(1, 'rgba(255,225,170,0)'); g.fillStyle = q; for (let e = 0; e < 4; e++) { const n = e * w * .12; g.beginPath(); g.moveTo(x + n, y(5)); g.lineTo(x + w - n, y(5)); g.lineTo(x + w * 2.3 - 150 + i * 40 - n * 3, y(400)); g.lineTo(x - 190 + i * 40 + n * 3, y(400)); g.fill(); } }
    g.restore();
  }
  // Far silhouettes
  for (let c = Math.max(0, Math.floor((top - 60) / 70)); c * 70 < bot + 60; c++) for (let k = 0; k < 2; k++) {
    const n = c * 7 + k; if (rand(n + .6) < .3) continue;
    const d = c * 70 + 40 + rand(n) * 50, kinds = zone(d), kind = kinds[Math.floor(rand(n + .3) * kinds.length)], rock = d > 10800, big = kind === 'whale' || kind === 'shark';
    if (big && rand(n + .9) < .6) continue;
    const base = water(d), tint = css(mix(base, d < 520 ? [6, 14, 28] : [110, 150, 200], d < 520 ? .72 : .17)), span = W + 300, dir = rand(n + .2) < .5 ? 1 : -1;
    const x = rock ? rand(n + .4) * W : ((rand(n + .4) * span + dir * t * (8 + rand(n + .5) * 22)) % span + span) % span - 150, bob = rock ? 0 : Math.sin(t * 1.4 + n) * 4;
    const im = sprite(kind, tint);
    if (kind === 'tiny') for (let j = 0; j < 7; j++) draw(im, x + (j * 31 % 113) - 50, y(d) + (j * 17 % 41) - 20 + bob + Math.sin(t * 3 + j) * 2, P, dir < 0);
    else draw(im, x, y(d) + bob, P, kind === 'angler' ? dir > 0 : kind === 'fish' ? dir > 0 : dir < 0);
  }
  // Ledges on both sides, with something growing on each
  for (let c = Math.max(0, Math.floor((top - 300) / 430)); c * 430 < bot + 300; c++) for (const side of [0, 1]) {
    const n = c * 2 + side, d = c * 430 + 330 + rand(n + 60) * 130, base = water(d), dark = d < 700, tint = css(mix(base, dark ? [3, 9, 20] : [70, 100, 150], dark ? .72 : .2)), back = css(mix(base, dark ? [3, 9, 20] : [70, 100, 150], dark ? .4 : .1));
    const kind = d < 640 ? 'kelp' : 'spire', reach = clamp(W * .26, 90, 330), X = v => side ? W - v : v, ly = y(d);
    if (ly < -60 || ly - 380 > H) continue;
    for (let k = 0; k < (W > 700 ? 4 : 2); k++) { const p = plant(kind, n * 5 + k + 1, k % 2 ? tint : back), px = X(18 + k * reach * .24); g.save(); if (kind === 'kelp') { g.translate(px, ly + 8); g.transform(1, 0, Math.sin(t * .7 + k + c) * .05, 1, 0, 0); g.translate(-px, -ly - 8); } g.drawImage(p, Math.round(px - p.width * P / 2), Math.round(ly + 8 - p.height * P), p.width * P, p.height * P); g.restore(); }
    g.fillStyle = tint; for (let i = 0; i < reach / 9; i++) { const f = i / (reach / 9), hh = (1 - f ** 1.6) * 96 + rand(n * 40 + i) * 14; g.fillRect(side ? W - i * 9 - 9 : i * 9, Math.round(ly + f * f * 26 + rand(i + n) * 6), 9.5, hh); }
  }
  // Drifting specks give the speed something to be measured against
  for (let i = 0; i < 70; i++) { const par = .5 + rand(i) * .9, span = H + 40, yy = (((rand(i + 100) * span - depth * S * par + t * 5 * par) % span) + span) % span - 20; if (y(0) > yy) continue; const len = clamp(Math.abs(vel) * par * .035, P, 46); g.fillStyle = `rgba(190,225,255,${.12 + rand(i + 7) * .28})`; g.fillRect(rand(i + 50) * W, yy - len / 2, par > 1.1 ? P : 2, len); }
  // The lamp: past 450 m only the middle of the screen is lit
  const night = clamp((depth - 420) / 500), hot = depth > 10900;
  if (night) { const r = Math.max(W, H) * .72, q = g.createRadialGradient(cx, fy, Math.min(W, H) * .16, cx, fy, r); q.addColorStop(0, 'rgba(0,0,6,0)'); q.addColorStop(1, `rgba(0,0,6,${(hot ? .6 : .82) * night})`); g.fillStyle = q; g.fillRect(-20, -20, W + 40, H + 40); }
  if (m !== 'home') glow(cx, fy - 20, 170, hot ? '#ff8a4a' : '#4fd6b8', .13 + .14 * clamp(Math.abs(vel) / 300) + .05 * night);
  // Ruler
  for (let d = Math.max(0, Math.ceil(top / 20) * 20); d < bot; d += 20) { const big = d % 100 === 0; g.fillStyle = 'rgba(160,200,240,.45)'; g.fillRect(W - (big ? 16 : 8), y(d) - 1, 16, 2); if (big && d && !(landed && Math.abs(y(d) - landY()) < 12)) text(d.toLocaleString('en') + 'm', W - 21, y(d), 17, 'rgba(170,205,240,.72)', 'right'); }
  g.fillStyle = 'rgba(160,200,240,.45)'; g.fillRect(W - 2, Math.max(0, y(0)), 2, H);
  const resting = m === 'result', narrow = W < 760;
  MARKS.forEach(([d, s], i) => { const ty = y(d); if (ty < 128 || ty > H - 20 || (lines !== null && TIERS.some(r => Math.abs(y(lines + r.metres) - 10 - ty) < 24)) || (narrow && Math.abs(ty - fy) < 58) || (resting && ty > fy - 150 && ty < fy + 210) || (m === 'ask' && ty > askY - 14 && ty < askY + 220) || m === 'home') return; const l = i % 2 === 0, zoneName = s === s.toUpperCase(); text(l ? '── ' + s : s + ' ──', l ? 12 : W - 76, ty, zoneName ? 23 : 18, zoneName ? '#a5f5da' : 'rgba(185,212,240,.8)', l ? 'left' : 'right'); });
  // Tier lines
  if (lines !== null) TIERS.forEach((r, i) => {
    const ly = y(lines + r.metres), at = lit[i], half = Math.min(W / 2 - 10, 400), age = at ? (now - at) / 1000 : 0, hit = landed?.i === i;
    if (ly < -20 || ly > H + 20 || (resting && !at)) return;
    const pulse = at ? Math.max(0, 1 - age * 1.1) : 0, a = at ? (resting && hit ? Math.max(0, .9 - age * .9) : .5 + pulse * .5) : .38;
    if (a <= 0) return; if (pulse) { g.fillStyle = rgba(r.color, pulse * .34); g.fillRect(-20, ly - 16 * pulse, W + 40, 32 * pulse); }
    g.fillStyle = at ? rgba(r.color, a) : `rgba(150,185,220,${a})`; const h = at ? 3 + pulse * 3 : 2;
    for (let x = -half; x < half; x += 12) g.fillRect(cx + x, ly - h / 2, 8, h);
    if (!(resting && hit) && ly > 134) text(`${r.name.toUpperCase()} · ${r.points}`, cx + half - 62, ly - 13 - pulse * 3, 19 + pulse * 5, at ? rgba(r.color, Math.min(1, a + .3)) : 'rgba(170,200,232,.75)', 'right', pulse * 16);
  });
  // Ink trail and bubbles
  if (fall && tag && !still && R() < .55) ink.push({ x: cx + tag.x + (R() - .5) * 40, d: depth + tag.off / S - 4, r: 10 + R() * 14, life: 1.5, c: tag.color });
  ink = ink.filter(p => (p.life -= dt) > 0); for (const p of ink) glow(p.x, y(p.d), p.r + (1.5 - p.life) * 34, p.c, p.life * .24);
  if (!still && (fall ? R() < .75 : R() < .05)) bubbles.push(m === 'home' || !fall ? { ...bub((R() - .5) * W * .9, 0), d: bot } : bub((R() - .5) * 90 + tag.x, 14 - tag.off));
  bubbles = bubbles.filter(b => (b.life -= dt * (fall || landed ? 1 : .35)) > 0 && b.d > 4);
  for (const b of bubbles) { b.d -= b.v * dt / S; const bx = cx + b.x + Math.sin(t * 4 + b.w) * 5, by = y(b.d), s = b.r * P; g.fillStyle = `rgba(200,235,255,${clamp(b.life) * .75})`; if (b.r === 1) g.fillRect(bx, by, P, P); else { g.fillRect(bx, by - s / 2, s, 2); g.fillRect(bx, by + s / 2 + 2, s, 2); g.fillRect(bx - 2, by - s / 2 + 2, 2, s); g.fillRect(bx + s, by - s / 2 + 2, 2, s); } }
  // The answer itself
  if (tag) {
    const hush = fall ? clamp((now - fall.t0 - fall.ms) / HUSH) : 0, age = (now - tag.t0) / 1000, v = clamp(Math.abs(vel) / 420), pop = still ? 1 : age < .3 ? 1 + Math.sin(age / .3 * Math.PI) * .22 : 1;
    if (!still) { tag.a = Math.sin(age * 2.1) * (.05 + v * .09); tag.x = Math.sin(age * 1.5) * (7 + v * 18); }
    let s = tag.label, size = 29; g.font = `${size}px Px,monospace`; while (g.measureText(s).width > W - 96 && size > 19) g.font = `${--size}px Px,monospace`; while (g.measureText(s).width > W - 96) s = s.slice(0, -3) + '…”';
    const w = g.measureText(s).width + 64, h = 46; tag.w = w;
    g.save(); g.translate(cx + tag.x, fy + 22); g.rotate(tag.a); g.scale(pop * (1 - v * .05) * (1 + hush * .09), pop * (1 + v * .1) * (1 + hush * .09)); notched(-w / 2, -h / 2, w, h); g.fillStyle = '#1c1533'; g.shadowColor = tag.color; g.shadowBlur = 18 + v * 14 + hush * 40; g.fill(); g.shadowBlur = 0;
    text(s, -12, 1, size, tag.color, 'center', 10); text('▼', w / 2 - 22, 1 + Math.sin(t * 12) * 3 * v, 21, tag.color, 'center'); g.restore();
  }
  // Banner creature
  if (landed) {
    const age = (now - landed.t0) / 1000, k = still ? 1 : clamp(age / .75), e = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2, im = sprite(landed.t.id), z = (H < 560 ? 3 : 5) * Math.max(.05, e), by = landY() - (H < 560 ? 58 : 92) + Math.sin(t * 2) * 5;
    if (landed.t.id === 'gem' && !still) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + t * .35; g.fillStyle = `rgba(255,216,74,${.1 + .05 * Math.sin(t * 3 + i)})`; g.beginPath(); g.moveTo(cx, by); g.lineTo(cx + Math.cos(a) * 460, by + Math.sin(a) * 460); g.lineTo(cx + Math.cos(a + .2) * 460, by + Math.sin(a + .2) * 460); g.fill(); }
    glow(cx, by - 14, 96 * e, landed.t.color, .36); draw(im, cx, by, z, false, clamp(age * 8));
    if (!narrow) text('YOU', W - 74, landY(), 18, '#ffb04d', 'right'); g.fillStyle = '#ffb04d'; g.fillRect(W - (narrow ? 34 : 70), landY() - 1, narrow ? 18 : 54, 2); g.fillRect(W - 12, landY() - 6, 12, 12);
  }
  for (const r of rings) { if ((r.wait -= dt) > 0) continue; r.life -= dt; r.r += r.v * dt; const n = Math.max(24, Math.floor(r.r / 5)); g.fillStyle = rgba(r.c, clamp(r.life) * .75); for (let i = 0; i < n; i++) { const a = i / n * 6.283; g.fillRect(cx + Math.round(Math.cos(a) * r.r / P) * P, landY() + 10 + Math.round(Math.sin(a) * r.r * .55 / P) * P, P * 1.6, P * 1.6); } }
  rings = rings.filter(r => r.life > 0);
  bits = bits.filter(p => (p.life -= dt) > 0 && p.y < H + 30);
  for (const p of bits) { p.vy += p.grav * dt; p.vx *= 1 - dt * 1.4; p.vy *= 1 - dt * (p.grav ? .9 : .1); p.x += p.vx * dt + (p.flip ? Math.sin(t * 3 + p.flip) * .8 : 0); p.y += p.vy * dt; g.globalAlpha = clamp(p.life * 2.2); g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.flip ? p.s * (.4 + Math.abs(Math.sin(t * 5 + p.flip))) : p.s); }
  g.globalAlpha = 1;
  // The seahorse follows whatever you sank
  const gx = fall ? cx + (tag?.w || 160) / 2 + 26 + Math.sin(t * 3.4) * 16 : m === 'result' ? cx - Math.min(W * .36, 210) + Math.sin(t * .9) * 26 : W * (m === 'home' ? .74 : .1) + Math.sin(t * .5) * W * .05;
  const gy = fall ? fy + 6 + Math.cos(t * 4.1) * 18 : m === 'result' ? landY() - 90 + Math.cos(t * 1.3) * 22 : H * (m === 'home' ? .72 : .66) + Math.cos(t * .8) * 16;
  const pull = fall ? 26 : 9; pal.vx += ((gx - pal.x) * pull - pal.vx * 7) * dt; pal.vy += ((gy - pal.y) * pull - pal.vy * 7) * dt; pal.x += pal.vx * dt; pal.y += pal.vy * dt;
  if (Math.abs(pal.vx) > 14) pal.face = Math.sign(pal.vx);
  glow(pal.x, pal.y, 62, '#ffa53a', .3 + .07 * Math.sin(t * 3)); draw(sprite('seahorse'), pal.x, pal.y, P, pal.face < 0, 1, clamp(pal.vy / 900, -.4, .4) * pal.face);
  g.restore();
}
document.fonts?.load('20px Px').catch(() => {});
requestAnimationFrame(frame);
