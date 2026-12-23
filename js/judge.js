// Asks the local launcher (play.py) about answers that are not on the list. On GitHub Pages this stays off.
let model = null;
const local = ['localhost', '127.0.0.1'].includes(location.hostname);

export async function connect() {
  if (!local) return null;
  try { model = (await (await fetch('api/status')).json()).model || null; } catch { model = null; }
  return model;
}
export const on = () => !!model;

// Returns {a, t} when accepted, false when refused, null when Qwen did not reply.
export async function ask(id, text) {
  try {
    const r = await fetch('api/judge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, text }), signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    const v = await r.json();
    if (v.ok !== true) return false;
    return { a: String(v.a), t: ['plankton', 'clever', 'schooler', 'rare', 'deep'].includes(v.t) ? v.t : 'deep' }; // never a gem
  } catch { return null; }
}
