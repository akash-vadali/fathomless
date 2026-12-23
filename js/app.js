import { TIERS, tier, SECONDS } from './tiers.js';
import { buildMatcher } from './match.js';
import * as store from './store.js';
import * as deck from './deck.js';
import * as scene from './scene.js';
import * as sound from './sound.js';
import * as judge from './judge.js';

const $ = id => document.getElementById(id), body = document.body;
const m = n => n.toLocaleString('en') + ' m';
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
let dive = null, round = null, timer = 0, sureTimer = 0;

const screen = name => { body.dataset.screen = name; };

function fit() {
  const v = window.visualViewport, h = v ? v.height : innerHeight;
  document.documentElement.style.setProperty('--vh', h + 'px');
  document.documentElement.style.setProperty('--vtop', (v ? v.offsetTop : 0) + 'px');
  scene.resize(innerWidth, h);
}
addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit); window.visualViewport?.addEventListener('scroll', fit);

scene.watch((d, top) => {
  if (body.dataset.screen === 'fall') $('depth').textContent = m(Math.round(d));
  $('hud').classList.toggle('dark', top > -30 && body.dataset.screen !== 'summary' && body.dataset.screen !== 'home');
});

function showHome() {
  screen('home'); delete body.dataset.gem; scene.setDepth(0);
  const best = store.get('best'), saved = store.get('dive');
  $('best').textContent = best ? `Your deepest dive: ${m(best.depth)} in ${best.rounds} ${best.rounds === 1 ? 'round' : 'rounds'}` : '';
  $('resume').hidden = !saved;
  if (saved) $('resume').textContent = `Resume at ${m(saved.depth)}`;
}

function begin(saved) {
  dive = saved || { depth: 0, score: 0, log: [], prev: store.get('best')?.depth || 0 };
  scene.setDepth(dive.depth);
  nextRound();
}

async function nextRound() {
  delete body.dataset.gem;
  scene.clearLines();
  $('answer').value = ''; $('msg').textContent = ''; $('form').classList.remove('low', 'no');
  $('depth').textContent = m(dive.depth); $('score').textContent = dive.score.toLocaleString('en'); $('round').textContent = `Round ${dive.log.length + 1}`;
  $('prompt').textContent = 'Lowering the bell…'; $('rule').textContent = '';
  setBusy(true, 'Drop'); drawClock(SECONDS);
  screen('ask');
  $('answer').focus({ preventScroll: true }); // inside the tap, so phones open the keyboard
  const mine = round = { over: false };
  let cat;
  try { cat = await deck.deal(); } catch {
    if (round !== mine) return;
    $('prompt').textContent = 'The next category did not load.'; $('rule').textContent = 'Check your connection. Trying again in a moment.';
    setTimeout(() => { if (round === mine) nextRound(); }, 3000); return;
  }
  if (round !== mine) return;
  Object.assign(mine, { cat, match: buildMatcher(cat), ends: performance.now() + SECONDS * 1000, asking: false, lastTick: 6 });
  $('prompt').textContent = cat.prompt; $('rule').textContent = cat.rule;
  setBusy(false, 'Drop'); $('answer').focus({ preventScroll: true });
  clearInterval(timer); timer = setInterval(tick, 100);
  deck.prepare().catch(() => {});
}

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
    mine.asking = true; const t0 = performance.now(); setBusy(true, 'Asking…'); $('msg').textContent = 'Not on the list. Asking Qwen.';
    const v = await judge.ask(mine.cat.id, typed);
    if (round !== mine || mine.over) return;
    mine.asking = false; mine.ends += performance.now() - t0; setBusy(false, 'Drop');
    if (v) return finish({ ...v, typed, how: 'qwen' });
    return refuse(v === null ? 'Qwen did not reply. Try another answer.' : `Qwen says no to “${typed}”. Try again.`);
  }
  refuse(`“${typed}” does not sink. Try again.`);
});

async function finish(hit) {
  round.over = true; clearInterval(timer);
  const t = hit && tier(hit.t), entry = { id: round.cat.id, prompt: round.cat.prompt, a: hit?.a || null, t: hit?.t || null };
  dive.log.push(entry);
  if (t) { dive.depth += t.metres; dive.score += t.points; }
  // Saved before the animation, so closing the tab never loses a round.
  const best = store.get('best');
  if (dive.depth > (best?.depth || 0)) store.set({ best: { depth: dive.depth, score: dive.score, rounds: dive.log.length } });
  store.set({ dive });
  const mine = round;
  $('answer').blur();
  if (t) {
    screen('fall'); sound.drop();
    await scene.sink(t.metres, hit.a, t.color, i => sound.line(i));
    if (round !== mine) return;
    if (t.id === 'gem') { body.dataset.gem = ''; sound.gem(); scene.burst(); } else sound.land();
    $('r-tier').textContent = t.name; $('r-tier').style.color = t.color;
    $('r-answer').textContent = hit.a;
    $('r-gain').textContent = `+${t.points} points, ${m(t.metres)} deeper`;
    $('r-note').textContent = hit.how === 'typo' ? `Read “${hit.typed}” as ${hit.a}.` : hit.how === 'qwen' ? 'Not on our list. Qwen let it through.' : t.notes[Math.floor(Math.random() * t.notes.length)];
  } else {
    sound.timeout();
    $('r-tier').textContent = 'Out of time'; $('r-tier').style.color = '';
    $('r-answer').textContent = 'The bell did not move.'; $('r-gain').textContent = '0 points'; $('r-note').textContent = '';
  }
  $('depth').textContent = m(dive.depth); $('score').textContent = dive.score.toLocaleString('en');
  screen('result'); $('next').focus({ preventScroll: true });
}

function endDive() {
  clearInterval(timer); round = null; store.set({ dive: null });
  if (!dive.log.length) return showHome();
  delete body.dataset.gem; scene.setDepth(dive.depth);
  const n = dive.log.length, isBest = dive.depth > dive.prev, best = store.get('best');
  $('s-title').textContent = `You reached ${m(dive.depth)}`;
  $('s-best').textContent = isBest ? (dive.prev ? `A new personal best. The old one was ${m(dive.prev)}.` : 'Your first personal best.') : best ? `Your personal best is still ${m(best.depth)}.` : '';
  $('s-stats').replaceChildren(...[['rounds', n], ['points', dive.score.toLocaleString('en')], ['metres a round', Math.round(dive.depth / n)], ['timeouts', dive.log.filter(r => !r.t).length]].map(([k, v]) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); return d; }));
  $('log').replaceChildren(...dive.log.map(logRow));
  screen('summary'); $('summary').scrollTop = 0;
}
function logRow(r) {
  const t = r.t && tier(r.t), box = el('details'), s = el('summary'), track = el('span', null, 'track'), fill = el('i');
  fill.style.width = (t ? t.metres / 10 : 0) + '%'; fill.style.background = t ? t.color : ''; track.append(fill);
  s.append(el('b', r.a || 'Out of time'), el('strong', t ? `${t.name}, ${m(t.metres)}` : '0 m'), el('span', r.prompt, 'q'), track);
  box.append(s);
  box.addEventListener('toggle', async () => {
    if (!box.open || box.children.length > 1) return;
    const all = el('div', 'Loading…', 'all'); box.append(all);
    try {
      const cat = await deck.category(r.id);
      all.replaceChildren(...[...TIERS].reverse().map(q => { const p = el('p'); p.append(el('b', q.name + ': '), cat.answers.filter(a => a.t === q.id).map(a => a.a).join(', ')); return p; }));
    } catch { all.remove(); box.open = false; }
  });
  return box;
}

$('start').onclick = () => { store.set({ dive: null }); begin(); };
$('resume').onclick = () => begin(store.get('dive'));
$('next').onclick = nextRound;
$('again').onclick = () => begin();
$('tohome').onclick = showHome;
$('end').onclick = () => {
  const b = $('end');
  if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap to end'; sureTimer = setTimeout(() => { b.classList.remove('sure'); b.textContent = 'End dive'; }, 2500); return; }
  clearTimeout(sureTimer); b.classList.remove('sure'); b.textContent = 'End dive'; endDive();
};
const drawSound = () => { $('sound').textContent = store.get('sound') ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', store.get('sound')); };
$('sound').onclick = () => { store.set({ sound: !store.get('sound') }); drawSound(); };
$('tiers').replaceChildren(...TIERS.map(t => { const li = el('li'), d = el('div'); d.append(el('b', t.name), el('small', t.what)); li.append(d, el('span', t.points + ' pts'), el('span', m(t.metres))); return li; }));

fit(); drawSound(); showHome();
$('start').disabled = true;
deck.loadIndex().then(() => { $('start').disabled = false; deck.prepare().catch(() => {}); }).catch(() => { $('judge').textContent = 'The categories did not load. Check your connection and reload the page.'; });
judge.connect().then(name => { if (name) $('judge').textContent = `Qwen (${name}) is judging answers that are not on the list.`; });
