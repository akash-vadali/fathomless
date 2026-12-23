// Plays the game in a real browser. Needs Playwright and a running copy of the game:
//   node tests/play.js http://localhost:8765/ [rounds|paths|judge]
const { chromium } = require('playwright');
const [, , url, only] = process.argv, shots = process.env.SHOTS;
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n, x); };
const open = async (b, opt = {}) => { const p = await (await b.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce', ...opt })).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(url); await p.waitForSelector('#start:enabled'); return p; };
const ready = p => p.waitForFunction(() => document.body.dataset.screen === 'ask' && !document.querySelector('#drop').disabled);
const cat = p => p.evaluate(async () => { const q = document.querySelector('#prompt').textContent; for (const [list, dir] of [['index', 'categories'], ['standins', 'standins']]) { const e = (await (await fetch(`data/${list}.json`)).json()).find(c => c.prompt === q); if (e) return (await fetch(`data/${dir}/${e.id}.json`)).json(); } });
const say = async (p, t) => { await p.fill('#answer', t); await p.press('#answer', 'Enter'); };
const T = {
  async rounds(b) {
    const p = await open(b); const total = await p.evaluate(async () => { const g = async n => (await (await fetch(`data/${n}.json`)).json()).map(c => c.id); return new Set([...await g('index'), ...await g('standins')]).size; }), n = Math.min(total, 36), seen = []; let depth = 0;
    await p.click('#start');
    const M = { plankton: 100, clever: 150, schooler: 300, rare: 600, deep: 850, gem: 1000 }, order = Object.keys(M);
    for (let i = 0; i < n; i++) { await ready(p); const c = await cat(p); seen.push(c.id); const a = c.answers.find(a => a.t === order[i % 6]); depth += M[a.t]; await say(p, a.a); await p.waitForSelector('#next:visible'); if (i < n - 1) await p.click('#next'); }
    ok('no category repeats in a full pass', new Set(seen.slice(0, Math.min(total, n))).size === Math.min(total, n));
    if (n > total) ok('second pass uses every category again, no back-to-back repeat', new Set(seen.slice(total)).size === total && seen[total] !== seen[total - 1]);
    ok('depth adds up over ' + n + ' rounds', (await p.textContent('#depth')) === depth.toLocaleString('en') + 'm', depth);
    await p.click('#end'); await p.click('#end'); ok('summary depth', (await p.textContent('#s-title')).includes(depth.toLocaleString('en')));
    await p.reload(); ok('personal best survives reload', (await p.textContent('#best')).includes(depth.toLocaleString('en')));
    ok('no page errors', !p.errs.length, p.errs.join());
  },
  async paths(b) {
    const p = await open(b); await p.click('#start'); await ready(p); let c = await cat(p);
    const long = c.answers.find(a => a.a.length > 8 && /^[a-z ]+$/i.test(a.a)).a, typo = long.slice(0, 4) + long.slice(5);
    await say(p, 'zzqx'); ok('wrong answer can be retried', (await p.textContent('#msg')).includes('floats back up') && await p.isVisible('#answer'));
    await say(p, typo); await p.waitForSelector('#next:visible'); ok('typo accepted', (await p.textContent('#r-answer')) === `“${long}”`, typo + ' -> ' + long);
    const before = await p.textContent('#depth'); await p.reload(); await p.waitForSelector('#start:enabled');
    ok('dive can be resumed', (await p.textContent('#resume')).includes(before)); await p.click('#resume'); await ready(p); ok('depth restored', (await p.textContent('#depth')) === before);
    const t0 = Date.now(); await p.waitForSelector('#next:visible', { timeout: 28000 }); const s = (Date.now() - t0) / 1000;
    ok('timeout after 25 s scores 0', s > 23.5 && s < 26 && (await p.textContent('#r-gain')).startsWith('+0 PTS') && (await p.textContent('#depth')) === before, s.toFixed(1) + ' s');
    if (shots) await p.screenshot({ path: shots + '/timeout.png' }); ok('no page errors', !p.errs.length, p.errs.join());
    const k = await open(b, { viewport: { width: 360, height: 380 }, isMobile: true, hasTouch: true }); await k.click('#start'); await ready(k);
    const box = await k.evaluate(() => ['#ask', '.entry', '#hud'].map(i => { const r = document.querySelector(i).getBoundingClientRect(); return [r.top, r.bottom]; }));
    ok('phone with keyboard open: nothing overlaps', box[2][1] <= box[0][0] + 6 && box[0][1] < box[1][0] && box[1][1] <= 381, JSON.stringify(box)); if (shots) await k.screenshot({ path: shots + '/keyboard.png' });
  },
  async seven(b) { // the short mode: exactly 7 prompts, its own best, and it can be resumed
    const p = await open(b); await p.click('#seven'); const seen = []; let score = 0;
    for (let i = 0; i < 7; i++) {
      await ready(p); if (i === 0) ok('shows prompt 1 of 7', (await p.textContent('#label')) === 'prompt 1 of 7' && (await p.locator('#pips i').count()) === 7);
      const c = await cat(p); seen.push(c.id); const a = c.answers.find(a => a.t === (i % 2 ? 'rare' : 'gem')); score += i % 2 ? 60 : 100; await say(p, a.a); await p.waitForSelector('#next:visible');
      if (i === 2) { await p.reload(); await p.waitForSelector('#seven:enabled'); ok('a short dive resumes where it was', (await p.textContent('#resume')) === 'RESUME PROMPT 4 OF 7'); await p.click('#resume'); }
      else { ok(`button after prompt ${i + 1}`, (await p.textContent('#next')).startsWith(i < 6 ? 'GO DEEPER' : 'SEE YOUR DIVE')); await p.click('#next'); }
    }
    ok('ends by itself after 7', await p.isVisible('#summary') && (await p.textContent('#s-title')) === (score * 10).toLocaleString('en') + 'm' && (await p.textContent('#s-stats')).includes(`${score}/700`), score); ok('7 different categories', new Set(seen).size === 7);
    if (shots) await p.screenshot({ path: shots + '/seven.png' });
    await p.reload(); await p.waitForSelector('#seven:enabled'); const best = await p.textContent('#best'); ok('its best is kept apart from endless', best.includes('best 7 prompts ' + (score * 10).toLocaleString('en')) && !best.includes('endless') && !(await p.isVisible('#resume'))); ok('no page errors', !p.errs.length, p.errs.join());
  },
  async judge(b) { // run against play.py with a model attached
    const p = await open(b); await p.waitForFunction(() => document.querySelector('#judge').textContent); await p.click('#start'); await ready(p);
    await say(p, 'Quibblefrond'); await p.waitForFunction(() => document.body.dataset.screen === 'result' || /Qwen says no/.test(document.querySelector('#msg').textContent), null, { timeout: 25000 });
    ok('unlisted answer goes to the judge', true, await p.evaluate(() => document.body.dataset.screen === 'result' ? document.querySelector('#r-tier').textContent + ' / ' + document.querySelector('#r-note').textContent : document.querySelector('#msg').textContent)); ok('no page errors', !p.errs.length, p.errs.join());
  },
};
(async () => { const b = await chromium.launch(); for (const k of only ? [only] : ['rounds', 'paths', 'seven']) await T[k](b); await b.close(); process.exit(bad ? 1 : 0); })().catch(e => { console.log('FAIL', e.message.slice(0, 400)); process.exit(1); });
