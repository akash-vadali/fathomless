// node tests/deck.mjs : no category repeats until all are used, and a reshuffle never brings one straight back.
import { pick, after } from '../js/deck.js';
let bad = 0;
for (const n of [1, 2, 3, 10, 37, 500]) {
  const ids = Array.from({ length: n }, (_, i) => 'c' + i); let gap = Infinity, whole = true; const starts = new Set();
  for (let run = 0; run < (n > 100 ? 20 : 400); run++) {
    let s = { seen: [], recent: [] }; const at = {}, dealt = [];
    for (let i = 0; i < n * 4; i++) { const id = pick(ids, s.seen, s.recent); s = after(ids, id, s.seen, s.recent); if (id in at) gap = Math.min(gap, i - at[id]); at[id] = i; dealt.push(id); }
    for (let p = 0; p < 4; p++) whole &&= new Set(dealt.slice(p * n, p * n + n)).size === n;
    starts.add(dealt.slice(0, 5).join());
  }
  const good = whole && gap > Math.floor(n / 2) && (n < 10 || starts.size > 15); bad += !good;
  console.log(good ? 'ok  ' : 'FAIL', `${n} categories: every pass complete ${whole}, soonest repeat after ${gap} rounds, ${starts.size} different openings`);
}
process.exit(bad ? 1 : 0);
