// The sea. World units are metres; S screen pixels to a metre.
// Scenery is drawn on a small canvas (one dot = P screen pixels) and enlarged; light and text are drawn sharp on top.
import { TIERS } from './tiers.js';
import { sprite } from './sprites.js';
import { still } from './motion.js';

const P = 2, S = 2;
const RAMP = [[0, '#1c93cf'], [30, '#1680bd'], [120, '#146cab'], [250, '#145794'], [400, '#123f73'], [452, '#0e2c55'], [466, '#071526'], [700, '#050e1b'], [1150, '#03070f'], [1400, '#050e1b'], [2300, '#040a15'], [2750, '#010308'], [3000, '#060f1d'], [4600, '#040a14'], [5700, '#010308'], [6050, '#070b1a'], [9500, '#050713'], [10900, '#010207'],
  [11050, '#190d14'], [20000, '#1c0f15'], [33000, '#120709'], [34500, '#260d0b'], [80000, '#33120a'], [150000, '#280a1c'], [250000, '#12061c']];
const ZONES = [['reef', 455, 1290], ['spire', 1400, 2760], ['boulder', 2900, 5650], ['basalt', 5900, 10820], ['strata', 11000, 33000], ['magma', 34300, 1e12]];
const MARKS = [[45, 'as deep as holiday divers go'], [200, 'sunlight runs out'], [385, 'nobody free-dives past here'], [443, 'empire state building, upside down'], [700, 'pressure: 71x the surface'], [828, 'burj khalifa, upside down'],
  [1000, 'THE MIDNIGHT ZONE'], [1642, 'the bottom of lake baikal'], [2250, 'giant hot vents smoke here'], [2992, 'deepest whale dive on record'], [3682, 'average depth of the ocean'], [4000, 'THE ABYSS'], [4806, 'mont blanc, upside down'], [6000, 'THE HADAL ZONE'],
  [7200, 'fewer people have been here than space'], [8336, 'deepest fish ever filmed'], [8849, 'everest, upside down'], [10935, 'THE SEA FLOOR. KEEP GOING'], [11500, 'you are now in rock'], [12262, 'deepest hole ever drilled'],
  [16000, 'no map covers this part'], [20000, 'the fish have stopped asking'], [27000, 'it is getting warm'], [35000, 'THE MANTLE'], [50000, 'how are you still going'], [75000, 'please return the ocean when finished'], [100000, 'THE EDGE OF SPACE, THE WRONG WAY']];

const cvs = document.getElementById('sea'), g = cvs.getContext('2d');
const layer = () => { const c = document.createElement('canvas'); return [c, c.getContext('2d')]; };
const [low, lg] = layer(), [lit2, tg] = layer(), [mask, mg] = layer();
const art = {};
for (const n of ['rays', 'kelp0', 'kelp1', 'kelp2', ...ZONES.flatMap(z => [z[0], z[0] + '-glow'])]) { const i = new Image(); i.onload = () => { art[n] = i; }; i.src = `art/${n}.webp`; }

let W = 0, H = 0, askY = 200, depth = 0, anchor = null, vel = 0, dip = 0, fall = null, tag = null, lines = null, lineT = 0, lit = [], landed = null, shake = 0, pan = null, onFrame = () => {};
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
const rgba = (h, a) => `rgba(${hex(h)},${a})`, pale = (h, k = .45) => css(mix(hex(h), [255, 255, 255], k));
const rand = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }, R = Math.random;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); }, mode = () => document.body.dataset.screen;
const landAt = () => H < 560 ? .4 : .47;
const target = () => mode() === 'home' ? H * .6 : mode() === 'ask' ? askY : H * landAt();
export const landY = () => H * landAt();

export function resize(w, h, card) {
  askY = card;
  const r = Math.min(devicePixelRatio || 1, 2), cw = Math.round(w * r), ch = Math.round(h * r);
  if (cvs.width !== cw || cvs.height !== ch) { cvs.width = cw; cvs.height = ch; for (const c of [low, lit2, mask]) { c.width = Math.ceil(w / P) + 1; c.height = Math.ceil(h / P) + 2; } }
  W = w; H = h; g.setTransform(r, 0, 0, r, 0, 0); g.imageSmoothingEnabled = false;
  if (anchor === null) { anchor = target(); pal.x = w * .15; pal.y = h * .75; }
}
export function setDepth(d, keepCamera) { depth = d; fall = tag = lines = landed = pan = null; if (!keepCamera) anchor = target(); bits = []; ink = []; bubbles = []; rings = []; }
export const watch = fn => { onFrame = fn; };
export function clearLines() { lines = tag = landed = null; }
// Opening shot: the camera sinks from the sky down to the first question.
export function descend(ms) { pan = still ? null : { from: anchor, t0: performance.now(), ms }; }
// Bubbles from the answer box, one little puff for each key.
export function puff(x, y) { if (!still) for (let i = 0; i < 4; i++) bubbles.push({ x: x - W / 2 + (R() - .5) * 26, d: depth + (y - anchor) / S, r: 1 + Math.floor(R() * 3), v: 34 + R() * 60, w: R() * 7, life: 1.6 + R() * 1.8 }); }

// How long each fall takes, and the held breath on the line before the answer breaks.
const DUR = { 100: 4000, 150: 4100, 300: 4300, 600: 5000, 850: 6000, 1000: 7000 }, HUSH = 320;
export const seconds = metres => (still ? 400 : DUR[metres]) / 1000;
export function sink(metres, label, color, cardHeight, onLine) {
  lines = depth; lineT = performance.now(); lit = []; landed = null; pan = null;
  tag = { label: `“${label.toUpperCase()}”`, color, off: cardHeight, x: 0, a: 0, t0: performance.now() };
  const y = anchor + cardHeight + 10;
  if (!still) { shake = 3.5; for (let i = 0; i < 34; i++) bits.push({ x: W / 2 + (R() - .5) * 110, y, vx: (R() - .5) * 170, vy: -30 - R() * 150, s: P, c: R() < .5 ? '#bfefff' : pale(color, .3), life: .5 + R() * 1.1, max: 1.6, grav: -14 }); }
  for (let i = 0; i < 7; i++) ink.push({ ...blot((R() - .5) * 26, depth + (cardHeight - 2) / S, 11 + R() * 8, color), life: 3.2 });
  for (let i = 0; i < 26; i++) bubbles.push({ ...bub((R() - .5) * Math.min(W * .8, 460), -R() * 190 - 110), r: R() < .5 ? 1 : 2 });
  const last = TIERS.findIndex(t => t.metres === metres);
  return new Promise(done => { fall = { from: depth, to: depth + metres, t0: performance.now(), ms: seconds(metres) * 1000, last, onLine, done, off: tag.off }; });
}
const bub = (x, up) => ({ x, d: depth - up / S, r: 1 + Math.floor(R() * 3), v: 26 + R() * 50, w: R() * 7, life: 2 + R() * 2 });
const blot = (x, d, r, c) => ({ x, d, r, c, life: 2.2, vx: (R() - .5) * 12, dots: Array.from({ length: 11 }, () => { const a = R() * 6.3, q = Math.sqrt(R()); return [Math.cos(a) * q, Math.sin(a) * q, .35 + R() * .6]; }) });

export function land(t, i) {
  const x = W / 2, y = landY(), w = tag?.w || 160;
  landed = { t, i, t0: performance.now() };
  if (!still) {
    shake = 5 + i * 2.6;
    for (let k = 0; k < 70 + i * 22; k++) { const px = (R() - .5) * w; bits.push({ x: x + px, y: y + 22 + (R() - .5) * 30, vx: px * 1.7 + (R() - .5) * 130, vy: -R() * (150 + i * 30) + 30, s: P * (1 + Math.floor(R() * 2.2)), c: R() < .18 ? '#ffffff' : R() < .4 ? css(mix(hex(t.color), [10, 14, 30], .55)) : t.color, life: 1 + R() * 2, max: 3, grav: 110 }); }
    for (let k = 0; k < 7; k++) ink.push(blot((R() - .5) * w * .5, depth + (8 + R() * 26) / S, 9 + R() * 12, t.color));
    for (let k = 0; k <= (i > 3 ? 1 : 0); k++) rings.push({ r: 20, v: 420 - k * 110, c: t.color, life: 1.1, wait: k * .22 });
    for (let k = 0; k < 10 + i * 4; k++) bubbles.push(bub((R() - .5) * w * 1.3, R() * 30));
    if (t.id === 'gem') for (let k = 0; k < 130; k++) bits.push({ x: R() * W, y: -20 - R() * H * .9, vx: (R() - .5) * 30, vy: 90 + R() * 130, s: P * (1 + Math.floor(R() * 2)), c: ['#ffe14a', '#ff5ac8', '#5fe3ee', '#ffffff', '#b98cff'][k % 5], life: 4 + R() * 3, max: 9, grav: 0, flip: R() * 7 });
  }
  pal.vy -= 420; tag = null;
}

const glow = (c, x, y, r, color, a) => { const q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(color, a)); q.addColorStop(.35, rgba(color, a * .42)); q.addColorStop(1, rgba(color, 0)); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); };
// A bar of light that fades out in every direction, made once per colour.
const bars = new Map();
function bar(color) {
  if (!bars.has(color)) { const [c, x] = layer(); c.width = 256; c.height = 64; const v = x.createLinearGradient(0, 0, 0, 64); for (const [p, a] of [[0, 0], [.3, .1], [.44, .42], [.5, 1], [.56, .42], [.7, .1], [1, 0]]) v.addColorStop(p, rgba(color, a)); x.fillStyle = v; x.fillRect(0, 0, 256, 64); x.globalCompositeOperation = 'destination-in'; const h = x.createLinearGradient(0, 0, 256, 0); for (const [p, a] of [[0, 0], [.22, .8], [.5, 1], [.78, .8], [1, 0]]) h.addColorStop(p, `rgba(0,0,0,${a})`); x.fillStyle = h; x.fillRect(0, 0, 256, 64); bars.set(color, c); }
  return bars.get(color);
}
function draw(img, x, y, k = P, flip = false, alpha = 1, rot = 0, c = g) {
  c.save(); c.globalAlpha *= alpha; c.translate(Math.round(x), Math.round(y)); if (rot) c.rotate(rot); if (flip) c.scale(-1, 1);
  c.drawImage(img, Math.round(-img.width * k / 2), Math.round(-img.height * k / 2), img.width * k, img.height * k); c.restore();
}
function notched(x, y, w, h, c = 4) { g.beginPath(); for (const [a, b] of [[2 * c, 0], [w - 2 * c, 0], [w - 2 * c, c], [w - c, c], [w - c, 2 * c], [w, 2 * c], [w, h - 2 * c], [w - c, h - 2 * c], [w - c, h - c], [w - 2 * c, h - c], [w - 2 * c, h], [2 * c, h], [2 * c, h - c], [c, h - c], [c, h - 2 * c], [0, h - 2 * c], [0, 2 * c], [c, 2 * c], [c, c], [2 * c, c]]) g.lineTo(x + a, y + b); g.closePath(); }
// Text is drawn pale with its colour as a halo, so it reads as something glowing rather than something painted.
const text = (s, x, y, size, color, align = 'left', halo = 0, haloColor = color, space = 1) => { g.font = `${size}px VT,monospace`; g.letterSpacing = space + 'px'; g.textAlign = align; g.fillStyle = color; if (halo) { g.shadowColor = haloColor; g.shadowBlur = halo * 2; } g.fillText(s, x, y); g.shadowBlur = 0; g.letterSpacing = '0px'; };

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
let img = null, buf = null;
function sea(topPx) { // a smooth fall-off of colour, with just enough dither to stop it banding
  const w = low.width, h = low.height, r0 = Math.floor(topPx / P);
  if (!img || img.width !== w || img.height !== h) { img = lg.createImageData(w, h); buf = new Uint32Array(img.data.buffer); }
  for (let y = 0; y < h; y++) {
    const row = r0 + y;
    if (row < 0) { buf.fill(0, y * w, y * w + w); continue; }
    const c = water(row * P / S), by = (row & 3) * 4, four = [0, 1, 2, 3].map(x => { const n = BAYER[by + x] / 16; return 0xff000000 | Math.floor(c[2] + n) << 16 | Math.floor(c[1] + n) << 8 | Math.floor(c[0] + n); });
    for (let x = 0; x < w; x++) buf[y * w + x] = four[x & 3];
  }
  lg.putImageData(img, 0, 0);
}
// One stretch of cliff on each side. Slices fade and draw back where a zone begins and ends.
function walls(c, topPx, reach, suffix = '', alpha = 1, scale = 1, shift = 0) {
  const w = low.width, h = low.height, r0 = Math.floor(topPx / P), step = 32;
  for (const [name, a, b] of ZONES) {
    const im = art[name + suffix]; if (!im || r0 * P / S > b || (r0 + h) * P / S < a) continue;
    const T = im.height;
    for (let v = Math.floor(r0 / step) * step; v < r0 + h; v += step) {
      const d = v * P / S, k = Math.min(smooth((d - a) / 150), smooth((b - d) / 150)); if (k <= 0) continue;
      c.globalAlpha = alpha * (.25 + .75 * k);
      for (const side of [0, 1]) {
        const sy = (((v + (side ? T * .43 | 0 : 0) + shift) % T) + T) % T, len = Math.min(step, T - sy), x = Math.round(reach - 122 * scale);
        c.save(); if (side) { c.translate(w, 0); c.scale(-1, 1); }
        c.drawImage(im, 0, sy, im.width, len, x, v - r0, im.width * scale, len);
        if (len < step) c.drawImage(im, 0, 0, im.width, step - len, x, v - r0 + len, im.width * scale, step - len);
        c.restore();
      }
    }
  }
  c.globalAlpha = 1;
}
function kelp(topPx, t) {
  const r0 = Math.floor(topPx / P), w = low.width, foot = 505 * S / P - r0;
  if (foot < 0 || foot - 330 > low.height) return;
  const n = 2;
  for (const back of [1, 0]) for (const side of [0, 1]) for (let i = 0; i < (back ? n : 1); i++) {
    const im = art['kelp' + (i + side + back) % 3]; if (!im) continue;
    const id = i * 4 + side * 2 + back, k = back ? .62 : .8, tall = im.height * k * (.8 + rand(id) * .3), base = back ? (w > 420 ? 62 : 34) + i * -38 : (w > 420 ? 22 : 6), x0 = side ? w - base : base, y0 = foot + 26 - rand(id + 5) * 34;
    lg.globalAlpha = back ? .34 : .92;
    for (let v = 0; v < 26; v++) { const f = v / 26, up = 1 - f, sway = Math.sin(t * .75 + up * 2.2 + id) * up * up * 11; lg.drawImage(im, 0, Math.floor(f * im.height), im.width, Math.ceil(im.height / 26), Math.round(x0 - im.width * k / 2 + sway), Math.round(y0 - tall + f * tall), im.width * k, Math.ceil(tall / 26)); }
  }
  lg.globalAlpha = 1;
}
const zone = d => d < 420 ? ['fish', 'fish', 'tiny', 'fish', 'jelly'] : d < 1400 ? ['whale', 'fish', 'jelly', 'shark', 'tiny'] : d < 10800 ? ['angler', 'jelly', 'angler', 'tiny'] : null;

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
      if (!still) { shake = Math.max(shake, 1.6 + i * .5); const y = anchor + tag.off + dip; for (let n = 0; n < 22; n++) bits.push({ x: W / 2 + (R() - .5) * 90, y: y + (R() - .5) * 4, vx: (R() - .5) * 190, vy: -20 - R() * 90, s: P, c: pale(TIERS[i].color, .3), life: .4 + R() * .8, max: 1.2, grav: 40 }); }
    }
    if (k0 === 1) { depth = fall.to; if (still || now - fall.t0 > fall.ms + HUSH) { anchor = landY(); const f = fall; fall = null; f.done(); } else if (!still) shake = Math.max(shake, .4 + (now - fall.t0 - fall.ms) / HUSH * 1.8); }
  } else if (pan && m === 'ask') {
    const k = clamp((now - pan.t0) / pan.ms); anchor = pan.from + (askY - pan.from) * smooth(k); if (k === 1) pan = null;
  } else anchor += (target() - anchor) * (still ? 1 : 1 - Math.exp(-dt * 3));
  vel += ((dt ? (depth - d0) / dt : 0) - vel) * .3;
  dip += (clamp(vel / 520) * H * .1 - dip) * Math.min(1, dt * 4);    // the camera lags a little behind a fast fall
  shake *= Math.exp(-dt * 5);
  const sx = shake > .3 ? (R() - .5) * shake * 2 : 0, sy = shake > .3 ? (R() - .5) * shake * 2 : 0, eye = anchor + dip + (fall ? 0 : Math.sin(t * .7) * 3.5);   // even at rest, the camera breathes
  const y = d => eye + (d - depth) * S, top = depth - eye / S, bot = top + H / S, cx = W / 2, fy = eye + (tag?.off || 0), topPx = top * S, sub = topPx - Math.floor(topPx / P) * P;
  onFrame(depth, y(lines ?? depth), fall !== null || pan !== null || Math.abs(anchor - target()) > .5);
  const speed = clamp(Math.abs(vel) / 420), dark = smooth((depth - 260) / 700), hot = depth > 10900, reach = clamp(W * .165, 46, 250) / P;

  g.clearRect(0, 0, W, H); g.save(); g.translate(sx, sy); g.textBaseline = 'middle';
  if (top < 8) { // sky
    const h = y(0), q = g.createLinearGradient(0, h - 640, 0, h); q.addColorStop(0, '#2b1a66'); q.addColorStop(.36, '#8a2f9e'); q.addColorStop(.68, '#ff4f8f'); q.addColorStop(.88, '#ff9a5c'); q.addColorStop(1, '#ffd98a'); g.fillStyle = q; g.fillRect(-20, -20, W + 40, h + 40);
    const sunx = W * .7, suny = h - 6, u = clamp(W / 90, 6, 11); 
    for (let i = 0; i < 46; i++) { const sy = h - 200 - rand(i + 9) * 520; if (sy < H * .5) { g.fillStyle = `rgba(255,240,255,${clamp((h - 260 - sy) / 260) * (.45 + .45 * Math.sin(t * (1 + rand(i) * 2) + i * 5))})`; g.fillRect(rand(i + 77) * W, sy, 2 + (i % 5 === 0 ? 1 : 0), 2 + (i % 5 === 0 ? 1 : 0)); } }
    glow(g, sunx, suny, u * 50, '#ff8a5c', .85); glow(g, sunx, suny, u * 24, '#fff3a0', .7);
    for (let r = -14; r <= 2; r++) { const hw = Math.round(Math.sqrt(210 - r * r)); g.fillStyle = css(mix([255, 247, 150], [255, 62, 150], clamp((r + 13) / 13))); g.fillRect(sunx - hw * u, suny + r * u, hw * 2 * u, u + .5); } for (let k = 0; k < 5; k++) { const f = (k / 5 + t * .035) % 1, r = -9 + f * 11, hw = Math.sqrt(Math.max(0, 210 - r * r)); g.fillStyle = `rgba(214,58,140,${.75 * Math.min(1, f * 3)})`; g.fillRect(sunx - hw * u - 2, suny + r * u, hw * 2 * u + 4, u * (.15 + f * .55)); }
    for (let i = 0; i < 7; i++) { const far = i % 3 === 0, k = far ? 2.5 : 4 + (i % 3) * 1.5, span = W + 420, x = ((rand(i + 2) * span + t * (far ? 2 : 4 + i)) % span) - 210, cy = h - 150 - rand(i + 40) * Math.max(140, H * .44), n = i % 2 ? 'cloud1' : 'cloud2'; draw(sprite(n, '#7a2a92', 1), x, cy + k * 2.4, k, false, far ? .3 : .55); draw(sprite(n, far ? '#c94fa8' : '#ff8fb8', 1), x, cy, k, false, far ? .55 : .95); }
  }
  // --- scenery, on the small canvas
  sea(topPx);
  const horizon = Math.round(-topPx / P);
  if (top < 0) { lg.fillStyle = '#0000'; }
  if (art.rays && top < 420) { lg.save(); lg.globalCompositeOperation = 'lighter'; const w = Math.max(low.width * 1.25, 420), h = 420; for (const [a, v, o] of [[.42, .5, 0], [.3, -.37, 90]]) { lg.globalAlpha = a * .4 * (.86 + .14 * Math.sin(t * .8 + o)); lg.drawImage(art.rays, Math.round((low.width - w) / 2 + Math.sin(t * .12 * v + o) * 46), horizon + 1, w, h); } lg.restore(); }
  lg.save(); // far cliffs, hazed and slower than the near ones
  walls(lg, topPx * .55 + (depth > 400 ? depth * S * .45 : 0), reach * 1.5, '', .1, .9, 211); lg.restore();
  for (let c = Math.max(0, Math.floor((top - 60) / 74)); c * 74 < bot + 60; c++) for (let k = 0; k < 2; k++) {
    const n = c * 7 + k, d = c * 74 + 44 + rand(n) * 50, kinds = zone(d); if (!kinds || rand(n + .6) < .42) continue;
    const kind = kinds[Math.floor(rand(n + .3) * kinds.length)]; if ((kind === 'whale' || kind === 'shark') && rand(n + .9) < .55) continue;
    const base = water(d), tint = css(d < 560 ? mix(base, [4, 14, 30], .6) : mix(base, [96, 140, 190], .13)), w = low.width, span = w + 160, dir = rand(n + .2) < .5 ? 1 : -1, x = ((rand(n + .4) * span + dir * t * (7 + rand(n + .5) * 14)) % span + span) % span - 80, yy = (d - top) * S / P + Math.sin(t * 1.2 + n) * 3.5;
    if (kind === 'tiny') for (let j = 0; j < 8; j++) draw(sprite('fish', tint), x + (j * 23 % 97) - 40, yy + (j * 13 % 37) - 18 + Math.sin(t * 2 + j), .8, dir > 0, 1, 0, lg);
    else if (kind === 'jelly' && d > 250) { const c = ['#ff5ac8', '#2ff1ff', '#b266ff'][n % 3], beat = Math.sin(t * 2.1 + n), up = yy - (beat > 0 ? beat * 5 : 0); lg.save(); lg.globalCompositeOperation = 'lighter'; glow(lg, x, up, 26 + beat * 4, c, .5 + beat * .12); lg.restore(); lg.save(); lg.translate(x, up); lg.scale(1 + beat * .1, 1 - beat * .1); draw(sprite('jelly', css(mix(hex(c), [255, 255, 255], .3)), 1), 0, 0, 1, false, .82, 0, lg); lg.restore(); }
    else if (kind === 'angler') { draw(sprite(kind, css(mix(base, [120, 90, 190], .34)), 1), x, yy, 1, dir > 0, 1, 0, lg); lg.save(); lg.globalCompositeOperation = 'lighter'; glow(lg, x + dir * 11, yy - 8, 24, '#ffe36b', .7 + .25 * Math.sin(t * 3.3 + n)); lg.restore(); }
    else draw(sprite(kind, tint, kind !== 'fish'), x, yy, kind === 'fish' ? 1.4 : 1, kind === 'angler' || kind === 'fish' ? dir > 0 : dir < 0, 1, 0, lg);
  }
  kelp(topPx, t);
  walls(lg, topPx, reach, '', .5); // in shadow, until a light passes
  // Light from the falling answer and its companion plays over the rock as they pass.
  const lx = (cx + (tag?.x || 0)) / P, ly = fy / P;
  if (depth > 330 && m !== 'home') {
    const L = Math.min(low.width, low.height);
    tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, low.width, low.height); walls(tg, topPx, reach);
    mg.globalCompositeOperation = 'source-over'; mg.clearRect(0, 0, low.width, low.height); mg.globalCompositeOperation = 'lighter';
    const c = landed ? landed.t.color : tag ? tag.color : '#5fc8e8', a = landed ? clamp(1.15 - (now - landed.t0) / 2600, .35) : fall ? .55 + speed * .35 : .34;
    glow(mg, lx, ly, Math.max(L * .78, reach * 2 + low.width * .3), css(mix(hex(c), [150, 215, 240], landed ? .25 : .55)), a); glow(mg, pal.x / P, pal.y / P, 74, '#ffb36a', .8);
    tg.globalCompositeOperation = 'source-in'; tg.drawImage(mask, 0, 0); // coloured light, only where there is rock
    lg.save(); lg.globalCompositeOperation = 'color-dodge'; lg.globalAlpha = W < 700 ? .42 : .62; lg.drawImage(lit2, 0, 0); lg.restore();
  }
  lg.save(); lg.globalCompositeOperation = 'lighter'; walls(lg, topPx, reach, '-glow', .85 + .15 * Math.sin(t * 1.3)); walls(lg, topPx, reach, '-glow', .3 + .3 * Math.sin(t * 2.7)); lg.restore();
  if (y(0) > 0) lg.clearRect(0, 0, low.width, Math.max(0, horizon));
  g.drawImage(low, 0, -sub, low.width * P, low.height * P);
  if (top < 8) { // the surface: a smooth swell with a bright lip, drawn sharp
    const s0 = y(0), wave = (x, o) => Math.sin(x / 92 + t * .8 + o) * 4 + Math.sin(x / 37 - t * 1.1 + o * 2) * 1.7;
    const path = o => { g.beginPath(); g.moveTo(-20, s0 + 30); for (let x = -20; x <= W + 20; x += 8) g.lineTo(x, s0 + wave(x, o)); g.lineTo(W + 20, s0 + 30); g.closePath(); };
    g.fillStyle = 'rgba(70,210,235,.5)'; g.save(); g.translate(0, -5); path(2.4); g.fill(); g.restore();
    const q = g.createLinearGradient(0, s0 - 6, 0, s0 + 32); q.addColorStop(0, '#38c4ee'); q.addColorStop(1, 'rgba(28,147,207,0)'); g.fillStyle = q; path(0); g.fill();
    g.shadowColor = '#6ff4ff'; g.shadowBlur = 14; g.strokeStyle = '#d8fdff'; g.lineWidth = 2; g.beginPath(); for (let x = -20; x <= W + 20; x += 8) g.lineTo(x, s0 + wave(x, 0)); g.stroke();
    g.shadowBlur = 0; g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 16; i++) { const f = (i + .5) / 16, wide = (90 - f * 50) * (.6 + .4 * Math.sin(t * 1.7 + i * 2.1)); g.fillStyle = `rgba(255,${150 - f * 60 | 0},${120 + f * 40 | 0},${.34 * (1 - f)})`; g.fillRect(W * .7 - wide + Math.sin(t * .9 + i) * 8, s0 + 6 + i * 7, wide * 2, 2.5); } g.restore();
    for (let i = 0; i < 3; i++) { const bx = ((rand(i + 3) * (W + 200) + t * (16 + i * 5)) % (W + 200)) - 100, by = s0 - 150 - i * 46 + Math.sin(t * .7 + i) * 12, w = Math.sin(t * 5 + i * 2) * 5; g.strokeStyle = '#2b1240'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(bx - 11, by - w); g.lineTo(bx, by); g.lineTo(bx + 11, by - w); g.stroke(); }
    const shipX = m === 'home' ? W * .3 : cx - Math.min(W * .3, 330); draw(sprite('ship', '', 1), shipX, s0 - 17 + wave(shipX, 0) * .7, W < 600 ? 1.5 : 2, false, 1, Math.sin(t * .8) * .02); { const k = W < 600 ? 1.5 : 2, lx = shipX - 22 * k, ly = s0 - 17 + wave(shipX, 0) * .7; glow(g, lx, ly - 6 * k, 34 * k, '#ffe36b', .34 + .08 * Math.sin(t * 9) * Math.sin(t * 2.3)); if (Math.sin(t * 2.2) > .3) glow(g, shipX + 12 * k, ly - 16 * k, 13 * k, '#ff3d63', .95); for (let i = 0; i < 6; i++) { const f = (t * .22 + i / 6) % 1; g.fillStyle = `rgba(90,40,110,${.42 * (1 - f)})`; const z = 4 + f * 13; g.fillRect(lx - 4 - f * 46 - Math.sin(t + i) * 4, ly - 20 * k - f * 58, z, z); } }
  }
  // --- light and air
  if (m !== 'home') { // the wash of light the answer leaves above it
    if (tag) { const long = 1.4 + speed * 1.1, x = cx + tag.x; g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, fy + 10); g.save(); g.scale(1, long); g.beginPath(); g.rect(-90, -90, 180, 90); g.clip(); glow(g, 0, 0, 46, '#2ff1ff', .1 + speed * .08); g.restore(); glow(g, 0, -34, 74, '#19c4ff', .34 + speed * .12); g.restore(); }
  }
  for (let i = 0; i < 80; i++) { const par = .45 + rand(i) * .95, span = H + 40, yy = (((rand(i + 100) * span - depth * S * par + t * 4 * par + (eye - askY) * .3) % span) + span) % span - 20; if (y(0) > yy) continue; const len = clamp(Math.abs(vel) * par * .016, P, 14); g.fillStyle = `rgba(190,228,255,${(.05 + rand(i + 7) * .24) * (.7 + .3 * Math.sin(t * 1.5 + i))})`; g.fillRect(rand(i + 50) * W + Math.sin(t * .4 + i) * 9, yy - len / 2, P, len); }
  // Glowing plankton: slow neon sparks that wander and wink
  if (!still) { g.save(); g.globalCompositeOperation = 'lighter'; const many = W < 700 ? 16 : 30; for (let i = 0; i < many; i++) { const span = H + 80, x = rand(i + 300) * W + Math.sin(t * .33 + i * 2) * 34, yy = (((rand(i + 400) * span - depth * S * .8 - t * (5 + rand(i) * 9)) % span) + span) % span - 40, on = Math.max(0, Math.sin(t * (.7 + rand(i + 5)) + i * 3)); if (yy < y(0) + 40 || on < .05) continue; const c = ['#2ff1ff', '#ff5ac8', '#7dffb0', '#b266ff'][i % 4], a = on * (.35 + dark * .5); glow(g, x, yy, 15, c, a * .6); g.fillStyle = pale(c, .6); g.globalAlpha = a; g.fillRect(x - 1, yy - 1, 2.5, 2.5); g.globalAlpha = 1; } g.restore(); }
  if (dark) { const r = Math.hypot(W, H) * .62, q = g.createRadialGradient(cx, fy, Math.min(W, H) * .2, cx, fy, r); q.addColorStop(0, 'rgba(1,3,10,0)'); q.addColorStop(.55, `rgba(1,3,10,${.3 * dark})`); q.addColorStop(1, `rgba(1,3,10,${(hot ? .55 : .74) * dark})`); g.fillStyle = q; g.fillRect(-20, -20, W + 40, H + 40); }
  { const q = g.createLinearGradient(0, 0, 0, 150); q.addColorStop(0, `rgba(3,8,20,${.5 * dark})`); q.addColorStop(1, 'rgba(3,8,20,0)'); g.fillStyle = q; g.fillRect(-20, -20, W + 40, 170); }
  // --- chart: ruler, notes, tier lines
  const resting = m === 'result', narrow = W < 760;
  for (let d = Math.max(0, Math.ceil(top / 20) * 20); d < bot; d += 20) { const big = d % 100 === 0; g.fillStyle = 'rgba(170,208,240,.2)'; g.fillRect(W - (big ? 14 : 7), y(d) - .5, 14, 1.5); if (big && d && !(landed && Math.abs(y(d) - landY()) < 12)) text(d.toLocaleString('en') + 'm', W - 19, y(d), 14, 'rgba(180,212,240,.34)', 'right'); }
  MARKS.forEach(([d, s], i) => {
    const ty = y(d); if (ty < 128 || ty > H - 20 || m === 'home' || (lines !== null && TIERS.some(r => Math.abs(y(lines + r.metres) - 10 - ty) < 24)) || (narrow && Math.abs(ty - fy) < 58) || (resting && ty > fy - 150 && ty < fy + 210) || (m === 'ask' && ty > askY - 14 && ty < askY + 240)) return;
    const l = i % 2 === 0, loud = s === s.toUpperCase(), a = clamp(Math.min(ty - 110, H - ty) / 70), side = clamp(W / 2 - 520, 12, 400); g.globalAlpha = a * (m === 'ask' ? .55 : .92);
    const at = l ? side + 30 : W - Math.max(76, side + 30); text(s, at, ty, loud ? 21 : 18, loud ? '#e9fbff' : '#d3e4f5', l ? 'left' : 'right', loud ? 9 : 3, loud ? '#58d8ee' : '#4a86b5', loud ? 3 : 1.4);
    g.fillStyle = 'rgba(200,225,245,.35)'; g.fillRect(l ? side : at + 6, ty - .5, 24, 1.5); g.globalAlpha = 1;
  });
  if (lines !== null) TIERS.forEach((r, i) => {
    const ly = y(lines + r.metres), at = lit[i], half = Math.min(W / 2 - 14, 392), age = at ? (now - at) / 1000 : 0, hit = landed?.i === i, seen = smooth((now - lineT) / 900 - i * .12);
    if (ly < -20 || ly > H + 20 || (resting && !at)) return;
    const pulse = at ? Math.exp(-age * 1.7) : 0, a = at ? (resting ? Math.max(0, .85 - age * (hit ? .8 : .25)) : .62 + pulse * .38) : .34 * seen; if (a <= 0) return;
    if (at) { g.save(); g.imageSmoothingEnabled = true; g.globalCompositeOperation = 'lighter'; const hum = .9 + .1 * Math.sin(t * 7 + i * 2), hh = 22 + pulse * 40; g.globalAlpha = Math.min(1, a * (.62 + pulse * .6) * hum); g.drawImage(bar(r.color), cx - half * 1.12, ly - hh, half * 2.24, hh * 2); g.restore(); }
    g.fillStyle = at ? pale(r.color, .6 + pulse * .4) : '#a9c8e4'; g.globalAlpha = a; const n = Math.floor(half / 7); for (let k = -n; k < n; k++) { g.globalAlpha = a * clamp((n - Math.abs(k)) / 9, .15); g.fillRect(cx + k * 7, ly - 1, 4, 2); } g.globalAlpha = 1;
    if (!(resting && hit) && ly > 134) { g.globalAlpha = Math.min(1, a * 1.25); const s = `${r.name.toUpperCase()} · ${r.points}`, lx2 = cx + half - (narrow ? 44 : 8); text(s, lx2, ly - 13, 17, at ? pale(r.color, .6) : '#c4daee', 'right', at ? 10 + pulse * 12 : 0, r.color, 1.6); const tw = g.measureText(s).width + s.length * 1.6; draw(sprite(r.id, '', 1), lx2 - tw - 20, ly - 14, .62, false, at ? 1 : .6); g.globalAlpha = 1; }
  });
  // --- ink, bubbles
  if (fall && tag && !still && R() < .035 + speed * .045) ink.push(blot(tag.x + (R() - .5) * 14, depth + tag.off / S - 5, 7 + R() * 8, tag.color));
  ink = ink.filter(p => (p.life -= dt * (landed ? 1.4 : 1)) > 0);
  for (const p of ink) { const a = clamp(p.life / 2.2), r = p.r * (1 + (1 - a) * 1.7), x = cx + (p.x += p.vx * dt), yy = y(p.d -= dt * 4), dk = mix(hex(p.c), [16, 4, 14], .5); glow(g, x, yy, r * 2.2, css(dk), Math.min(1, a) * .62); g.fillStyle = css(dk); for (const [u, v, s] of p.dots) { g.globalAlpha = Math.min(1, a) * s * .4; const z = Math.round(r * .5 / P) * P; g.fillRect(Math.round((x + u * r) / P) * P - z / 2, Math.round((yy + v * r) / P) * P - z / 2, z, z); } g.globalAlpha = 1; }
  if (!still && R() < (fall ? .1 + speed * .12 : .03)) bubbles.push(fall ? bub((R() - .5) * 60 + (tag?.x || 0), 14 - (tag?.off || 0)) : { ...bub((R() - .5) * W * .9, 0), d: bot });
  bubbles = bubbles.filter(b => (b.life -= dt * (fall || landed ? .8 : .45)) > 0 && b.d > 3);
  for (const b of bubbles) { b.d -= b.v * dt / S; const x = cx + b.x + Math.sin(t * 3 + b.w) * 4, yy = y(b.d), a = clamp(b.life) * .72; if (b.r === 1) { g.fillStyle = `rgba(205,240,255,${a})`; g.fillRect(x, yy, 3, 3); } else { const r = b.r * 1.9; g.strokeStyle = `rgba(190,232,250,${a})`; g.lineWidth = 1.5; g.beginPath(); g.arc(x, yy, r, 0, 7); g.stroke(); g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x - r * .5, yy - r * .5, 1.5, 1.5); } }
  // --- the answer
  if (tag) {
    const hush = fall ? clamp((now - fall.t0 - fall.ms) / HUSH) : 0, age = (now - tag.t0) / 1000, pop = still ? 1 : age < .4 ? 1 + Math.sin(age / .4 * Math.PI) * .13 : 1;
    if (!still) { const calm = 1 - hush; tag.a = Math.sin(age * 1.9) * (.03 + speed * .06) * calm; tag.x = Math.sin(age * 1.4) * (5 + speed * 12) * calm; }
    let s = tag.label, size = 25; const fit = () => { g.font = `${size}px VT,monospace`; return g.measureText(s).width + s.length * 2; };
    while (fit() > W - 96 && size > 18) size--; while (fit() > W - 96) s = s.slice(0, -3) + '…”';
    const w = fit() + 56, h = 38; tag.w = w;
    g.save(); g.translate(cx + tag.x, fy + 22); g.rotate(tag.a); g.scale(pop * (1 + hush * .06), pop * (1 + speed * .04 + hush * .06));
    g.shadowColor = rgba(tag.color, .75 + hush * .25); g.shadowBlur = 22 + hush * 46; notched(-w / 2, -h / 2, w, h); g.fillStyle = `rgba(${mix([13, 20, 40], [28, 38, 66], dark)},.9)`; g.fill(); g.shadowBlur = 0; g.strokeStyle = rgba(tag.color, .7); g.lineWidth = 1.5; g.stroke();
    text(s, -13, 1, size, pale(tag.color, .5 + hush * .5), 'center', 11 + hush * 12, tag.color, 2); text('▼', w / 2 - 22, 1 + Math.sin(t * 5) * 2, 18, pale(tag.color, .3), 'center', 4, tag.color, 0); g.restore();
  }
  // --- landing
  if (landed) {
    const age = (now - landed.t0) / 1000, k = still ? 1 : clamp(age / .75), e = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2, by = landY() - (H < 560 ? 58 : 92) + Math.sin(t * 1.6) * 5, z = (H < 560 ? 1.6 : 2.6) * Math.max(.05, e);
    if (landed.t.id === 'gem' && !still) { g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + t * .22, w = .07 + .05 * Math.sin(t + i * 2), q = g.createRadialGradient(cx, by, 0, cx, by, 520); q.addColorStop(0, 'rgba(255,214,90,.34)'); q.addColorStop(1, 'rgba(255,170,40,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(cx, by); g.lineTo(cx + Math.cos(a - w) * 520, by + Math.sin(a - w) * 520); g.lineTo(cx + Math.cos(a + w) * 520, by + Math.sin(a + w) * 520); g.fill(); } g.restore(); }
    glow(g, cx, by, (138 + Math.sin(t * 2.4) * 12) * e, landed.t.color, .46 + .4 * Math.exp(-age * 3)); g.save(); g.shadowColor = landed.t.color; g.shadowBlur = 34; draw(sprite(landed.t.id, '', 1), cx, by, z, false, clamp(age * 6)); g.restore();
    if (!narrow) text('YOU', W - 74, landY(), 17, '#ffd6f2', 'right', 5, '#ff5ac8', 2); g.fillStyle = '#ff5ac8'; g.fillRect(W - (narrow ? 34 : 68), landY() - .5, narrow ? 18 : 52, 1.5); g.fillRect(W - 10, landY() - 5, 10, 10);
  }
  for (const r of rings) { if ((r.wait -= dt) > 0) continue; r.life -= dt; r.r += r.v * dt; r.v *= 1 - dt * .9; const a = clamp(r.life); g.save(); g.translate(cx, landY() + 10); g.scale(1, .5); for (const [lw, aa] of [[26, .08], [10, .14], [2.5, .5]]) { g.strokeStyle = rgba(r.c, a * a * aa); g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r.r, 0, 7); g.stroke(); } g.restore(); }
  rings = rings.filter(r => r.life > 0);
  bits = bits.filter(p => (p.life -= dt) > 0 && p.y < H + 30);
  for (const p of bits) { p.vy += p.grav * dt; p.vx *= 1 - dt * 1.5; p.vy *= 1 - dt * (p.flip ? .1 : 1.1); p.x += p.vx * dt + (p.flip ? Math.sin(t * 3 + p.flip) * .8 : 0); p.y += p.vy * dt; g.globalAlpha = clamp(p.life * 1.4); g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.flip ? p.s * (.4 + Math.abs(Math.sin(t * 5 + p.flip))) : p.s); }
  g.globalAlpha = 1;
  // --- the seahorse follows whatever you sank
  const gx = fall ? cx + (tag?.w || 160) / 2 + 16 + Math.sin(t * 2.4) * 14 : m === 'result' ? cx - Math.min(W * .36, 210) + Math.sin(t * .9) * 26 : W * (m === 'home' ? .74 : .1) + Math.sin(t * .5) * W * .05;
  const gy = fall ? fy + 4 + Math.cos(t * 2.9) * 16 : m === 'result' ? landY() - 90 + Math.cos(t * 1.3) * 22 : H * (m === 'home' ? .72 : .66) + Math.cos(t * .8) * 16;
  const pull = fall ? 22 : 7; pal.vx += ((gx - pal.x) * pull - pal.vx * 6.5) * dt; pal.vy += ((gy - pal.y) * pull - pal.vy * 6.5) * dt; pal.x += pal.vx * dt; pal.y += pal.vy * dt;
  if (Math.abs(pal.vx) > 14) pal.face = Math.sign(pal.vx);
  glow(g, pal.x, pal.y, 66, '#ffa01f', .42 + .06 * Math.sin(t * 2.4)); g.save(); g.shadowColor = '#ff9d3a'; g.shadowBlur = 18; draw(sprite('seahorse', '', 1), pal.x, pal.y, 1.3, pal.face < 0, 1, clamp(pal.vy / 900, -.4, .4) * pal.face); g.restore();
  g.restore();
}
document.fonts?.load('20px VT').catch(() => {});
requestAnimationFrame(frame);
