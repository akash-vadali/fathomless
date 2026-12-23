// node tests/parity.mjs : matcher behaviour, and JS/Python normalising agree on every answer.
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { norm, buildMatcher } from '../js/match.js';
const cats = {};
for (const d of ['standins', 'categories']) { const dir = new URL(`../data/${d}/`, import.meta.url); for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) cats[f.slice(0, -5)] = JSON.parse(readFileSync(new URL(f, dir))); }
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const words = Object.values(cats).flatMap(c => c.answers.flatMap(a => [a.a, ...(a.x || [])]));
const py = JSON.parse(execFileSync('python3', ['-c', 'import sys,json;sys.path.insert(0,"tools");from common import norm;print(json.dumps([norm(w) for w in json.load(sys.stdin)]))'], { cwd: new URL('..', import.meta.url), input: JSON.stringify(words), maxBuffer: 1e9 }));
words.forEach((w, i) => ok(norm(w) === py[i], `norm differs: ${w} js=${norm(w)} py=${py[i]}`));
for (const c of Object.values(cats)) { const m = buildMatcher(c); for (const a of c.answers) for (const n of [a.a, ...(a.x || [])]) ok(m(n)?.answer === a, `${c.id}: "${n}" does not find itself`); }
const t = (id, text, want) => { const r = buildMatcher(cats[id])(text); const got = r?.rejected ? 'REJECT' : r?.answer.a ?? null; ok(got === want, `${id} "${text}" -> ${got}, want ${want}`); };
if (cats.element) {
  t('element', 'dyprosium', 'Dysprosium'); t('element', 'the gold', 'Gold'); t('element', 'brass', 'REJECT'); t('element', 'banana', null); t('element', '   ', null);
  t('african-country', "cote d’ivoire", 'Ivory Coast'); t('african-country', 'SAO TOME', 'São Tomé and Príncipe'); t('african-country', 'Nigeria', 'Nigeria'); t('african-country', 'Niger', 'Niger'); t('african-country', 'Austria', null);
  t('cheese', 'mozarella', 'Mozzarella'); t('cheese', 'gruyere', 'Gruyère'); t('instrument', 'cornet', 'Cornet'); t('instrument', 'cornett', 'Cornett'); t('dog-breed', 'saint bernard', 'St. Bernard'); t('dog-breed', 'beagles', 'Beagle'); t('ball-sport', 'buzkashi', 'REJECT');
}
console.log(`${words.length} names checked, ${bad} failures`); process.exit(bad ? 1 : 0);
