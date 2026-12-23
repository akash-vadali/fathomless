// Text matching. norm() must stay identical to norm() in tools/common.py.
const SPECIAL = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', æ: 'ae', œ: 'oe', ß: 'ss', þ: 'th', ı: 'i' };

export function norm(text) {
  return text.toLowerCase()
    .replace(/[øłđðæœßþı]/g, c => SPECIAL[c])
    .normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/['’‘`´.]/g, '').replace(/&/g, ' and ').replace(/#/g, ' sharp ').replace(/\+/g, ' plus ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    .replace(/^(the|a|an) (?=.)/, '')
    .replace(/\bsaint\b/g, 'st');
}

// Edit distance where swapping two neighbouring letters counts as one slip.
export function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = [], p1 = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(p1[j] + 1, row[j - 1] + 1, p1[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], p2[j - 2] + 1);
      low = Math.min(low, row[j]);
    }
    if (low > max) return max + 1;
    p2 = p1; p1 = row;
  }
  return p1[b.length];
}

export function buildMatcher(category) {
  const exact = new Map();
  for (const ans of category.answers) {
    for (const name of [ans.a, ...(ans.x || [])]) {
      const key = norm(name);
      if (key && !exact.has(key)) exact.set(key, ans);
    }
  }
  const rejects = new Set((category.rejects || []).map(norm));

  // Returns {answer, how: 'exact'|'typo'}, {rejected: true}, or null.
  return function match(text) {
    const key = norm(text);
    if (!key) return null;
    if (exact.has(key)) return { answer: exact.get(key), how: 'exact' };
    if (rejects.has(key)) return { rejected: true };
    const alt = [key.replace(/s$/, ''), key + 's', key.replace(/ies$/, 'y'), key.replace(/es$/, ''), key.replace(/ /g, '')];
    for (const k of alt) if (k.length > 2 && exact.has(k)) return { answer: exact.get(k), how: 'exact' };
    if (key.length < 5) return null;
    // Typo forgiveness: one slip, or two in long words. A tie between two different answers is no match.
    let best = null, bestD = 99, tie = false;
    for (const [k, ans] of exact) {
      const max = Math.min(key.length, k.length) >= 9 ? 2 : Math.min(key.length, k.length) >= 5 ? 1 : 0;
      if (!max) continue;
      const d = distance(key, k, max);
      if (d > max) continue;
      if (d < bestD) { best = ans; bestD = d; tie = false; }
      else if (d === bestD && ans !== best) tie = true;
    }
    return best && !tie ? { answer: best, how: 'typo' } : null;
  };
}
