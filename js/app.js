import { TIERS, tier, SECONDS } from './tiers.js';
import { buildMatcher } from './match.js';
import * as store from './store.js';
import * as deck from './deck.js';
import * as scene from './scene.js';
import * as sound from './sound.js';
import * as judge from './judge.js';
import * as motion from './motion.js';

const $ = id => document.getElementById(id), body = document.body;
const m = n => n.toLocaleString('en') + 'm';
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
let dive = null, round = null, timer = 0, sureTimer = 0;

const screen = name => { body.dataset.screen = name; };

function fit() {
  const v = window.visualViewport, h = v ? v.height : innerHeight;
  document.documentElement.style.setProperty('--vh', h + 'px');
  document.documentElement.style.setProperty('--vtop', (v ? v.offsetTop : 0) + 'px');
  const card = h < 420 ? 72 : h < 560 ? 80 : Math.max(128, Math.round(h * .24));
  document.documentElement.style.setProperty('--card', card + 'px');
  scene.resize(innerWidth, h, card);
  document.documentElement.style.setProperty('--land', scene.landY() - 22 + 'px');
}
addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit); window.visualViewport?.addEventListener('scroll', fit);

// The card is fixed to the water: when the dive starts it is left behind above.
scene.watch((d, startY, moving) => {
  if (!moving || !['ask', 'fall'].includes(body.dataset.screen)) return;
  if (body.dataset.screen === 'fall') $('depth').textContent = m(Math.round(d));
  const up = startY - parseFloat(document.documentElement.style.getPropertyValue('--card'));
  $('ask').style.transform = `translateY(${up}px)`; $('ask').style.opacity = up < -60 ? Math.max(0, 1 + (up + 60) / 120) : 1;
});

function pips() {
  const last = dive.limit ? dive.log : dive.log.slice(-6), left = dive.limit ? Math.max(0, dive.limit - dive.log.length - 1) : 0;
  $('pips').replaceChildren(...last.map(r => { const i = el('i'); i.style.background = r.t ? tier(r.t).color : '#3a4660'; return i; }), ...(dive.limit && dive.log.length >= dive.limit ? [] : [el('i', null, 'now')]), ...Array.from({ length: left }, () => el('i')));
}
function flash(color) {
  body.style.setProperty('--t', color);
  const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
}
function countUp(from, to) {
  const b = $('score'), t0 = performance.now();
  if (motion.still || from === to) { b.textContent = to.toLocaleString('en'); return; }
  let shown = from;
  (function step() {
    if (!dive || dive.score !== to) return;
    const k = Math.min(1, (performance.now() - t0) / 1100), v = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
    if (v !== shown) { shown = v; b.textContent = v.toLocaleString('en'); if (v % 3 === 0) sound.count(k); }
    if (k < 1) requestAnimationFrame(step); else { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  })();
}

// Two ways to play. Each keeps its own personal best.
const SHORT = 7;
const bestKey = () => dive.limit ? 'best7' : 'best';

function showHome() {
  screen('home'); body.classList.remove('intro'); scene.setDepth(0);
  const best = store.get('best'), best7 = store.get('best7'), saved = store.get('dive');
  $('best').replaceChildren(...[best7 && `★ best 7 prompts ${m(best7.depth)}`, best && `★ best endless ${m(best.depth)}`].filter(Boolean).map(x => el('span', x)));
  $('resume').hidden = !saved || (saved.limit && saved.log.length >= saved.limit);
  if (saved && !$('resume').hidden) $('resume').textContent = `RESUME ${saved.limit ? `PROMPT ${saved.log.length + 1} OF ${saved.limit}` : `AT ${m(saved.depth)}`}`;
}

function begin(saved, limit = 0) {
  dive = saved || { depth: 0, score: 0, log: [], limit };
  if (!saved) dive.prev = store.get(bestKey())?.depth || 0;
  scene.setDepth(dive.depth, !dive.depth); sound.press();
  nextRound(!dive.log.length);
}

async function nextRound(opening) {
  scene.clearLines(); $('ask').style.transform = ''; $('ask').style.opacity = '';
  $('answer').value = ''; $('msg').textContent = ''; $('form').classList.remove('low', 'no');
  $('depth').textContent = m(dive.depth); $('score').textContent = dive.score.toLocaleString('en'); $('round').textContent = $('label').textContent = `prompt ${dive.log.length + 1}${dive.limit ? ' of ' + dive.limit : ''}`; pips();
  $('prompt').textContent = '…'; $('rule').textContent = '';
  setBusy(true, 'SINK'); drawClock(SECONDS);
  screen('ask');
  if (!motion.still) body.classList.add('intro');
  $('answer').focus({ preventScroll: true }); // inside the tap, so phones open the keyboard
  const mine = round = { over: false };
  const ready = motion.still ? null : descent(mine, opening);
  let cat;
  try { cat = await deck.deal(); } catch {
    if (round !== mine) return;
    $('prompt').textContent = 'The next category did not load.'; $('rule').textContent = 'Check your connection. Trying again in a moment.';
    setTimeout(() => { if (round === mine) nextRound(); }, 3000); return;
  }
  if (round !== mine) return;
  $('prompt').textContent = cat.prompt; $('rule').textContent = cat.rule;
  await ready; body.classList.remove('intro');
  if (round !== mine) return;
  Object.assign(mine, { cat, match: buildMatcher(cat), ends: performance.now() + SECONDS * 1000, asking: false, lastTick: 6 });
  setBusy(false, 'SINK'); $('answer').focus({ preventScroll: true });
  clearInterval(timer); timer = setInterval(tick, 100);
  deck.prepare().catch(() => {});
}

// Every question opens with a short descent and countdown, so there is time to read it. The first starts up in the sky.
async function descent(mine, opening) {
  if (opening) { scene.descend(2900); sound.surface(); }
  for (const n of opening ? [3, 2, 1] : [2, 1]) {
    if (round !== mine) return;
    $('count').textContent = `going under · clock starts in ${n}`;
    await new Promise(r => setTimeout(r, opening ? 1000 : 750));
  }
}
$('answer').addEventListener('input', () => {
  const r = $('answer').getBoundingClientRect(); scene.puff(r.left + Math.min(r.width - 20, 18 + $('answer').value.length * 11), r.top - 4); sound.key();
});

function setBusy(busy, label) { $('drop').disabled = busy; $('drop').textContent = label; }
function drawClock(left) {
  $('clock').textContent = Math.ceil(left);
  $('bar').firstElementChild.style.transform = `scaleX(${Math.max(0, left / SECONDS)})`;
  $('form').classList.toggle('low', left <= 5);
}
function tick() {
  if (!round || round.over || round.asking) return;
  const left = Math.max(0, (round.ends - performance.now()) / 1000);
  drawClock(left);
  if (left <= 5 && Math.ceil(left) < round.lastTick) { round.lastTick = Math.ceil(left); if (left) sound.tick(); }
  if (left <= 0) finish(null);
}
function refuse(text) {
  $('msg').textContent = text; sound.wrong();
  $('form').classList.remove('no'); void $('form').offsetWidth; $('form').classList.add('no');
  $('answer').select();
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const mine = round, typed = $('answer').value.trim();
  if (!mine?.cat || mine.over || mine.asking || !typed) return;
  if (performance.now() >= mine.ends) return finish(null);
  const hit = mine.match(typed);
  if (hit?.answer) return finish({ a: hit.answer.a, t: hit.answer.t, typed, how: hit.how });
  if (!hit && judge.on()) {
    // The clock stops while Qwen thinks, so a slow model never costs you time.
    mine.asking = true; const t0 = performance.now(); setBusy(true, '…'); $('msg').textContent = 'not on the list. asking Qwen…';
    const v = await judge.ask(mine.cat, typed);
    if (round !== mine || mine.over) return;
    mine.asking = false; mine.ends += performance.now() - t0; setBusy(false, 'SINK');
    if (v) return finish({ ...v, typed, how: 'qwen' });
    return refuse(v === null ? 'Qwen did not reply. try another answer' : `Qwen says no to “${typed}”. try again`);
  }
  refuse(`“${typed}” floats back up. try again`);
});

async function finish(hit) {
  round.over = true; clearInterval(timer);
  const t = hit && tier(hit.t), entry = { id: round.cat.id, prompt: round.cat.prompt, a: hit?.a || null, t: hit?.t || null };
  dive.log.push(entry);
  if (t) { dive.depth += t.metres; dive.score += t.points; }
  // Saved before the animation, so closing the tab never loses a round.
  const best = store.get(bestKey());
  if (dive.depth > (best?.depth || 0)) store.set({ [bestKey()]: { depth: dive.depth, score: dive.score, rounds: dive.log.length } });
  store.set({ dive });
  const mine = round;
  $('answer').blur();
  if (t) {
    const height = $('ask').offsetHeight, i = TIERS.indexOf(t);
    screen('fall'); sound.dive(scene.seconds(t.metres));
    await scene.sink(t.metres, hit.a, t.color, height, n => { if (n < i) sound.line(n); });
    if (round !== mine) return;
    t.id === 'gem' ? sound.gem() : sound.land(i);
    flash(t.color); scene.land(t, i); if (!motion.still) navigator.vibrate?.(20 + i * 12);
    $('r-tier').textContent = t.name; $('r-tier').className = t.id;
    $('r-answer').textContent = `“${hit.a}”`;
    $('r-gain').firstChild.textContent = `+${t.points} PTS`; $('r-gain').lastChild.textContent = ` · sank ${m(t.metres)}`;
    $('r-note').textContent = hit.how === 'typo' ? `read “${hit.typed}” as ${hit.a}` : hit.how === 'qwen' ? 'not on our list, but Qwen let it through' : t.notes[Math.floor(Math.random() * t.notes.length)];
  } else {
    sound.timeout(); flash('#7f93b3');
    $('r-tier').textContent = 'Nothing sank'; $('r-tier').className = '';
    $('r-answer').textContent = 'the clock ran out'; $('r-gain').firstChild.textContent = '+0 PTS'; $('r-gain').lastChild.textContent = ` · holding at ${m(dive.depth)}`; $('r-note').textContent = '';
  }
  $('depth').textContent = m(dive.depth); countUp(dive.score - (t ? t.points : 0), dive.score); pips();
  $('next').textContent = finished() ? 'SEE YOUR DIVE ▲' : 'GO DEEPER ▼';
  screen('result'); $('next').focus({ preventScroll: true });
}

function endDive() {
  clearInterval(timer); round = null; body.classList.remove('intro'); store.set({ dive: null });
  if (!dive.log.length) return showHome();
  scene.setDepth(dive.depth); sound.press();
  const n = dive.log.length, isBest = dive.depth > dive.prev, best = store.get(bestKey());
  $('s-title').textContent = m(dive.depth);
  $('s-best').textContent = isBest ? (dive.prev ? `★ new personal best, past ${m(dive.prev)}` : '★ your first personal best') : best ? `personal best: ${m(best.depth)}` : '';
  $('s-stats').replaceChildren(...[['prompts', n], ['points', dive.limit ? `${dive.score}/${dive.limit * 100}` : dive.score.toLocaleString('en')], ['m each', Math.round(dive.depth / n)], ['timeouts', dive.log.filter(r => !r.t).length]].map(([k, v]) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); return d; }));
  $('chart').replaceChildren(...dive.log.map((r, i) => { const b = el('i'), t = r.t && tier(r.t); b.style.setProperty('--h', (t ? 8 + t.metres / 1000 * 84 : 2) + '%'); b.style.setProperty('--t', t ? t.color : '#5d6b86'); b.style.setProperty('--d', Math.min(i, 24) * .05 + 's'); b.title = `${i + 1}. ${r.a || 'timeout'}`; return b; }));
  $('log').replaceChildren(...dive.log.map(logRow));
  screen('summary'); $('summary').scrollTop = 0;
}
function logRow(r) {
  const t = r.t && tier(r.t), box = el('details'), s = el('summary');
  box.style.setProperty('--t', t ? t.color : '#93a9c9');
  s.append(el('b', r.a || 'nothing sank'), el('strong', t ? `+${t.points}` : '+0'), el('span', r.prompt, 'q'), el('span', t ? t.name : 'timeout', 'n'));
  box.append(s);
  box.addEventListener('toggle', async () => {
    if (!box.open || box.children.length > 1) return;
    const all = el('div', 'Loading…', 'all'); box.append(all);
    try {
      const cat = await deck.category(r.id);
      all.replaceChildren(...[...TIERS].reverse().map(q => { const p = el('p'), h = el('b', q.name + ': '); h.style.color = q.color; p.append(h, cat.answers.filter(a => a.t === q.id).map(a => a.a).join(', ')); return p; }));
    } catch { all.remove(); box.open = false; }
  });
  return box;
}

const finished = () => dive.limit && dive.log.length >= dive.limit;
$('seven').onclick = () => { store.set({ dive: null }); begin(null, SHORT); };
$('start').onclick = () => { store.set({ dive: null }); begin(); };
$('resume').onclick = () => begin(store.get('dive'));
$('next').onclick = () => finished() ? endDive() : nextRound();
$('again').onclick = () => begin(null, dive.limit);
$('tohome').onclick = showHome;
$('end').onclick = () => {
  const b = $('end');
  if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'SURE?'; sureTimer = setTimeout(() => { b.classList.remove('sure'); b.textContent = 'END DIVE'; }, 2500); return; }
  clearTimeout(sureTimer); b.classList.remove('sure'); b.textContent = 'END DIVE'; endDive();
};
const drawMotion = () => { $('motion').textContent = motion.still ? 'MOTION OFF' : 'MOTION ON'; $('motion').setAttribute('aria-pressed', !motion.still); $('motion').classList.toggle('alert', motion.still); };
$('motion').onclick = () => { motion.toggle(); drawMotion(); };
const drawSound = () => {
  const on = store.get('sound');
  $('sound').innerHTML = `<svg viewBox="0 0 11 11" aria-hidden="true"><path d="M0 4h2v3H0zM2 3h1v5H2zM3 2h1v7H3zM4 1h1v9H4z"/><path d="${on ? 'M6 4h1v3H6zM8 3h1v5H8zM10 2h1v7h-1z' : 'M6 3h1v1H6zM7 4h1v1H7zM8 5h1v1H8zM9 4h1v1H9zM10 3h1v1h-1zM7 6h1v1H7zM6 7h1v1H6zM9 6h1v1H9zM10 7h1v1h-1z'}"/></svg>`;
  $('sound').setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); $('sound').setAttribute('aria-pressed', on);
};
$('sound').onclick = () => { store.set({ sound: !store.get('sound') }); drawSound(); };
for (const c of 'FATHOMLESS') { const i = el('i', c); i.style.setProperty('--n', $('title').children.length); $('title').append(i); }
$('tiers').replaceChildren(...TIERS.map(t => { const li = el('li'), d = el('div'), h = el('b', t.name); h.style.color = t.color; d.append(h, el('small', t.what)); li.append(d, el('span', t.points + ' pts'), el('span', m(t.metres))); return li; }));

fit(); drawSound(); drawMotion(); showHome();
$('start').disabled = $('seven').disabled = true;
deck.loadIndex().then(() => { $('start').disabled = $('seven').disabled = false; deck.prepare().catch(() => {}); }).catch(() => { $('judge').textContent = 'The categories did not load. Check your connection and reload the page.'; });
// The optional Qwen in the browser: offered, never started unasked, and remembered once accepted.
async function qwenOn() {
  const b = $('qwen'); b.disabled = true; b.textContent = 'QWEN: STARTING…';
  try {
    const name = await judge.start((p, text) => { b.textContent = /cache/i.test(text) ? `QWEN: LOADING ${Math.round(p * 100)}%` : `QWEN: DOWNLOADING ${Math.round(p * 100)}%`; });
    b.textContent = 'TURN QWEN OFF'; $('judge').textContent = `● ${name} is running in your browser and judges answers that are not on the list`;
  } catch (e) {
    console.warn('Qwen did not start:', e); await judge.stop(); b.textContent = 'TRY QWEN AGAIN'; $('judge').textContent = 'Qwen could not start here. The game works without it.';
  }
  b.disabled = false;
}
$('qwen').onclick = async () => {
  if (!judge.on()) return qwenOn();
  await judge.stop(); $('judge').textContent = ''; $('qwen').textContent = 'TURN QWEN ON';
};
judge.connect().then(async name => {
  if (name) { $('judge').textContent = `● Qwen (${name}) judges answers that are not on the list`; return; }
  const can = await judge.offer(); if (!can) return;
  $('qwen-row').hidden = false; $('qwen').textContent = 'TURN QWEN ON';
  $('qwen-note').textContent = `optional: judges answers not on the list, on your device. one ${can.size} download${can.phone ? ', so use Wi-Fi' : ''}, and it makes mistakes`;
  if (judge.crashed()) { store.set({ qwen: false, qwenTrying: false }); $('qwen-note').textContent = 'Qwen was too much for this device last time and the page closed. you can try again, or play without it'; }
  else if (store.get('qwen')) qwenOn();
});
