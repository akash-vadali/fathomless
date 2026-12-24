#!/usr/bin/env python3
"""Ask your local Qwen for the answers to every category in content/categories.txt.

    python3 tools/generate.py --limit 2       try it on the next 2 categories
    python3 tools/generate.py --push          do them all, uploading to GitHub as it goes
    python3 tools/generate.py --target 200    aim for more answers in each category
    python3 tools/generate.py --only us-state --redo

It aims for 100 answers in each category and stops early where that many do not exist.
Stop it at any time with Ctrl+C and run it again: every model reply is kept in work/,
so it carries on from the exact step where it stopped.
"""
import argparse, json, os, random, subprocess, sys, time, urllib.parse, urllib.request
from collections import Counter
import qwen
from catlist import categories
from common import CATS, ROOT, VERSION, current, load, norm, rebuild_index, save_category
from validate import check

WORK = ROOT / "work" / f"v{VERSION}"
WIKI = os.environ.get("WIKI_API", "https://en.wikipedia.org/w/api.php")
STR = {"type": "string", "maxLength": 60}
LIST = {"type": "object", "additionalProperties": False, "required": ["answers"], "properties": {"answers": {"type": "array", "items": STR, "maxItems": 40}}}

def numbered(n, item):
    """A reply with one entry per question, named by number, so the model cannot lose its place."""
    keys = [str(i + 1) for i in range(n)]
    return {"type": "object", "additionalProperties": False, "required": keys, "properties": {k: item for k in keys}}
def obj(**props):
    return {"type": "object", "additionalProperties": False, "required": list(props), "properties": props}
YES = {"type": "string", "enum": ["yes", "no"]}

WRITER = """You write answer lists for a trivia game. Only give real, correct answers that satisfy the category and its rule.
Never invent anything and never pad the list: do not make up variations by adding words to an earlier answer. If you run out of real answers, stop; a short list is fine.
Every answer must be a different thing. Give each one's usual English name only, with no explanation, numbering or brackets. Order them from best known to least known."""
CHECKER = """You are a strict fact checker for a trivia game. For each numbered answer:
is = one specific fact that shows you know what it is (where, who, when or what it looks like), decided without looking at the category. Never just repeat the category.
fits = yes only if that makes it a real, correct answer to the category under its rule. Made-up things, things you can state no specific fact about, and things from the same topic that are not themselves an answer get no.
known = out of 100 ordinary adults, how many have heard of it and know it belongs here: 100 everyone, 80 most, 50 half, 20 keen quizzers, 5 enthusiasts, 1 specialists."""
ASKS = [  # (tier hint, how many times, request)
    ("plankton", 1, "the 12 answers that most people would shout out first"),
    ("schooler", 1, "35 well-known answers just past the most obvious ones, that most adults have heard of"),
    ("rare", 1, "35 answers that a keen quiz player would know but most casual players would skip"),
]
LETTERS = {"type": "object", "additionalProperties": False, "required": list("ABCDEFGHIJKLMNOPQRSTUVWYZ"), "properties": {c: STR for c in "ABCDEFGHIJKLMNOPQRSTUVWYZ"}}
HINT = {"plankton": 95, "schooler": 72, "rare": 40, "deep": 15, "extra": 60}

class Job:
    """One category. ask() remembers replies on disk, which is what makes the script resumable."""
    def __init__(self, cat, model):
        self.cat, self.model, self.path = cat, model, WORK / f"{cat['id']}.json"
        try:
            self.log = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            self.log = {}
        self.head = {"category": cat["prompt"], "rule": cat["rule"]}

    def ask(self, step, system, body, schema, temperature=0.3, tokens=1400):
        if step in self.log:
            return self.log[step]
        for attempt in range(3):
            try:
                reply = qwen.ask(self.model, system, json.dumps({**self.head, **body}, ensure_ascii=False), schema, 900, temperature + attempt * 0.2, tokens)
                break
            except (ValueError, KeyError) as e:  # cut off or malformed: try again a little differently
                print(f"    {step}: unreadable reply, retrying ({type(e).__name__})")
        else:
            reply = {}
        return self.keep(step, reply)

    def keep(self, step, reply):
        self.log[step] = reply
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.log, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.path)
        return reply

def clean(name):
    return " ".join(str(name).split()).strip(" .,;:-*•\"'")

def usable(name):
    return bool(norm(name)) and len(name) <= 60 and not any(c in name for c in "()[]{}<>|/\n") and name.lower() not in ("none", "n/a", "unknown")

def chunks(rows, n):
    return [rows[i:i + n] for i in range(0, len(rows), n)]

def padded(names):
    """Spot padding such as 'Pine Cone Gall Midge, Pine Cone Gall Locust, ...': one stem used again and again."""
    stems = Counter(w for n in names for w in {" ".join(norm(n).split()[:2])} if len(norm(n).split()) > 2)
    first = Counter(norm(n).split()[0] for n in names if len(norm(n).split()) > 1)
    out, used = set(), Counter()
    for n in names:
        words = norm(n).split()
        for key, count, most in ((" ".join(words[:2]), stems, 2 if len(words) > 2 else 99), (words[0], first, max(6, len(names) // 14))):
            if count[key] > most + 2:
                used[key] += 1
                if used[key] > most:
                    out.add(n)
    return out

def merge_twins(rows, prompt):
    """'Bull' and 'Bull shark' are one answer when the extra word comes from the category itself."""
    words = {w.rstrip("s") for w in norm(prompt).split() if len(w) > 2}
    by, out = {norm(r["a"]): r for r in rows}, []
    for r in rows:
        w = norm(r["a"]).split()
        full = next((by[" ".join(w + [x])] for x in words if " ".join(w + [x]) in by), None)
        if full and full is not r:
            full.setdefault("x", []).append(r["a"]); full["known"] = max(full["known"], r["known"]); full["hint"] = max(full["hint"], r["hint"], key=HINT.get); full["pos"] = min(full["pos"], r["pos"])
        else:
            out.append(r)
    return out

def grade(job, label, names):
    """The model checks a list blind, saying what each thing is before deciding. Returns {name: known} for those that fit."""
    good = {}
    item = obj(**{"is": {"type": "string", "maxLength": 60}, "fits": YES, "known": {"type": "integer", "minimum": 0, "maximum": 100}})
    for c, part in enumerate(chunks(names, 15)):
        r = job.ask(f"{label}{c}:{len(names)}", CHECKER, {"answers": [f"{i + 1}. {n}" for i, n in enumerate(part)]}, numbered(len(part), item), 0, 1300)
        for i, n in enumerate(part):
            v = r.get(str(i + 1)) or {}
            if v.get("fits") == "yes" and isinstance(v.get("known"), int):
                good[n] = min(100, max(1, v["known"]))
    return good

def has_page(names):
    """Which of these names have a Wikipedia page (redirects count). None if Wikipedia cannot be reached."""
    spellings = {}                            # page titles are case sensitive, so try the likely spellings
    for n in names:
        for t in (n[:1].upper() + n[1:], n[:1].upper() + n[1:].lower(), n.title()):
            spellings.setdefault(t, n)
    found = set()
    for part in chunks(list(spellings), 50):
        url = WIKI + "?" + urllib.parse.urlencode({"action": "query", "format": "json", "formatversion": 2, "redirects": 1, "titles": "|".join(part)})
        for attempt in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "trivia-list-checker/1.0"}), timeout=20) as f:
                    q = json.load(f)["query"]
                break
            except (OSError, ValueError, KeyError):
                time.sleep(2 * attempt + 1)
        else:
            return None
        real = {p["title"] for p in q.get("pages", []) if not p.get("missing") and not p.get("invalid")}
        moved = {m["from"]: m["to"] for k in ("normalized", "redirects") for m in q.get(k, [])}
        for t in part:
            end, seen = t, set()
            while end in moved and end not in seen:
                seen.add(end); end = moved[end]
            if end in real:
                found.add(spellings[t])
    return found

def drop_inventions(job, good, deep):
    """A model asked for obscure answers makes some up and then vouches for them, so those need a page on Wikipedia."""
    doubtful = [n for n in good if n in deep and good[n] <= 20]
    if not doubtful:
        return good
    step = f"pages:{len(doubtful)}"
    if step not in job.log:
        found = has_page(doubtful)
        if found is None:
            print(f"    could not reach Wikipedia, so {len(doubtful)} obscure answers are left out", flush=True)
            return {n: k for n, k in good.items() if n not in doubtful}
        job.keep(step, sorted(found))
    return {n: k for n, k in good.items() if n not in doubtful or n in job.log[step]}

def build(cat, model, target=100):
    job, found = Job(cat, model), {}          # norm -> [name, tier hint]
    def add(names, hint):
        before = len(found)
        for name in map(clean, names or []):
            k = norm(name)
            if usable(name) and k not in found and k.rstrip("s") not in found and k + "s" not in found:
                found[k] = [name, hint]
        return len(found) - before
    for tier, times, what in ASKS:
        for i in range(times):
            r = job.ask(f"{tier}{i}", WRITER, {"request": f"Give {what}.", "do_not_repeat": [v[0] for v in found.values()][-260:]}, LIST, 0.3 + i * 0.12)
            add(r.get("answers"), tier)
    # Obscure ones are asked for by letter. Left to itself a model gets stuck on one pattern: Pine Beetle, Pine Moth, Pine ...
    for i in range(8):
        if len(found) >= target * 1.3:
            break
        r = job.ask(f"letters{i}", WRITER, {"request": "For each letter give one obscure but real answer whose name starts with that letter, the kind only an enthusiast would know. Write none for a letter where you do not know a real one.", "do_not_repeat": [v[0] for v in found.values()][-260:]}, LETTERS, 0.3 + i * 0.12, 600)
        if add([v for k, v in r.items() if norm(str(v))[:1] == k.lower()], "deep") < 4:
            break                             # the model has run dry
    names = [v[0] for v in found.values()]
    for n in padded(names):
        found.pop(norm(n), None)

    # Tempting wrong answers. They are fact-checked too: any that turn out to be right join the answers instead.
    wrong = job.ask("wrong", "You help write a trivia game.", {"request": "Give up to 8 things that are definitely NOT correct answers to this category, but that players might mistakenly type. Example: for 'Name a planet' that would be Moon, Sun or Alpha Centauri, never Mars. Do not give any correct answers."}, LIST, 0.2, 300)
    tempting = [n for n in map(clean, wrong.get("answers") or []) if usable(n) and norm(n) not in found][:8]

    rows = [v[0] for v in found.values()] + tempting
    order = {norm(n): i for i, n in enumerate(rows)}
    random.Random(cat["id"]).shuffle(rows)    # mixed up, so the order gives nothing away
    good = grade(job, "grade", rows)
    good = drop_inventions(job, good, {v[0] for v in found.values() if v[1] == "deep"})
    rejects = [n for n in tempting if n not in good]
    kept = [{"a": n, "hint": found[norm(n)][1] if norm(n) in found else "extra", "known": good[n], "pos": order[norm(n)]} for n in good]
    kept = merge_twins(kept, cat["prompt"])

    # Rank by rarity: how many people know it, blended with where the model listed it. Ties keep the model's own order.
    for k in kept:
        k["score"] = k["known"] * 0.85 + HINT[k["hint"]] * 0.15
    kept.sort(key=lambda k: (-k["score"], k["pos"]))
    top = [k for k in kept if k["hint"] in ("plankton", "extra") and k["known"] >= 60][:10]
    top += [k for k in kept if k not in top][:max(0, 6 - len(top))]
    kept = kept[:target]
    rest = [k for k in kept if k not in top]
    n1, n2 = round(len(rest) * .22), round(len(rest) * .5)     # about half of everything left is a Deep Cut
    for k in top:
        k["t"] = "plankton"
    for i, k in enumerate(rest):
        k["t"] = "schooler" if i < max(1, n1) else "rare" if i < max(2, n2) else "deep"

    # The gem: obscure enough to be special, known enough that somebody will get it.
    pool = [k for k in rest if k["t"] == "deep" and k["known"] >= 3][:25] or [k for k in rest if k["t"] == "deep"][:25] or rest[-10:]
    if pool:
        r = job.ask(f"gem:{len(pool)}", "You help write a trivia game.", {"request": "Pick the number of the single most satisfying answer to be the hidden gem: rare, certainly correct, memorable and fun to say.", "answers": [f"{i + 1}. {k['a']}" for i, k in enumerate(pool)]}, obj(n={"type": "integer"}), 0, 40)
        n = r.get("n", 1)
        pool[n - 1 if isinstance(n, int) and 1 <= n <= len(pool) else 0]["t"] = "gem"

    names = {norm(x) for k in kept for x in [k["a"], *k.get("x", [])]} | {norm(x) for x in rejects}
    answers = [{"a": k["a"], "t": k["t"], **({"x": k["x"]} if k.get("x") else {})} for k in kept]

    # Other names, for the answers people really type. Each is checked, because "panther" is not another name for a lion.
    main_ones = [a for a in answers if a["t"] in ("plankton", "schooler", "gem")][:45]
    pairs = []
    for c, part in enumerate(chunks(main_ones, 15)):
        r = job.ask(f"alias{c}:{len(main_ones)}", "You help a trivia game recognise answers.", {"request": "For each numbered answer give up to 3 other names for exactly the same thing: true synonyms, short forms or official names. Most have none: then give an empty list. Never give a related, broader or narrower thing, and no misspellings.", "answers": [f"{i + 1}. {a['a']}" for i, a in enumerate(part)]}, numbered(len(part), {"type": "array", "maxItems": 3, "items": STR}), 0, 900)
        for i, a in enumerate(part):
            for al in map(clean, r.get(str(i + 1)) or []):
                k = norm(al)
                if usable(al) and k not in names and k + "s" not in names and k.rstrip("s") not in names:
                    names.add(k); pairs.append((a, al))
    for c, part in enumerate(chunks(pairs, 20)):
        r = job.ask(f"same{c}:{len(pairs)}", "You are a strict fact checker.", {"request": "For each numbered pair: do both names mean exactly the same thing in this category? Say no if one is a kind of the other, a relative of it, or a nonsense word.", "pairs": [f"{i + 1}. {a['a']} = {al}" for i, (a, al) in enumerate(part)]}, numbered(len(part), YES), 0, 400)
        for i, (a, al) in enumerate(part):
            if r.get(str(i + 1)) == "yes":
                a.setdefault("x", []).append(al)
            else:
                names.discard(norm(al))

    jokes = job.ask("clever", "You write jokes for a trivia game.", {"request": "Give 6 joke answers to this category: well-known phrases, brands, titles or puns that contain or play on the right word but are not real answers. Example: for 'Name a planet', Planet Hollywood. One to four words each. Clean humour."}, LIST, 0.7, 200)
    for j in list(map(clean, jokes.get("answers") or []))[:6]:
        if usable(j) and norm(j) not in names:
            names.add(norm(j)); answers.append({"a": j, "t": "clever"})
    order = {t: i for i, t in enumerate(["plankton", "clever", "schooler", "rare", "deep", "gem"])}
    answers.sort(key=lambda a: order[a["t"]])
    return {"id": cat["id"], "subject": cat["subject"], "prompt": cat["prompt"], "rule": cat["rule"], "source": model["model"], "v": VERSION, "rejects": rejects, "answers": answers}

def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")

def push(count):
    """Upload the finished categories. The live site then has them a minute or so later."""
    git("add", "data")
    if git("diff", "--cached", "--quiet", "--", "data").returncode:
        git("commit", "-m", f"Add answers: {count} categories", "--", "data")
    r = git("push")
    if r.returncode:
        p = git("pull", "--rebase")
        if p.returncode:
            git("rebase", "--abort")          # never leave the folder half way through
        r = git("push")
    print("    uploaded to GitHub" if r.returncode == 0 else "    could not upload yet, will try again: " + (r.stderr.strip().splitlines() or ["?"])[-1], flush=True)

def done(cid):
    """Finished by this version of the script, or written by hand."""
    f = CATS / f"{cid}.json"
    return f.exists() and current(load(f))

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--only", help="comma-separated category ids")
    ap.add_argument("--target", type=int, default=100, help="answers to aim for in each category")
    ap.add_argument("--push", action="store_true", help="commit and push data/ after every 5 categories")
    ap.add_argument("--redo", action="store_true", help="throw away earlier replies for the chosen categories")
    args = ap.parse_args()
    if args.redo and not args.only:
        sys.exit("--redo needs --only, so a whole run is never thrown away by accident")
    if args.push and git("remote", "get-url", "origin").returncode:
        sys.exit("--push needs a copy made with 'git clone', not an unzipped folder.")
    model = qwen.find()
    if not model:
        sys.exit("No Qwen model found. Start Ollama, or LM Studio's local server, then run this again.")
    print(f"Using {model['model']} on {model['server']} (size {model['size']}, {model['quant']})", flush=True)
    WORK.mkdir(parents=True, exist_ok=True)
    todo, only = categories(), set(filter(None, (args.only or "").split(",")))
    unknown = only - {c["id"] for c in todo}
    if unknown:
        sys.exit("No such category: " + ", ".join(sorted(unknown)))
    todo = [c for c in todo if (c["id"] in only if only else not done(c["id"]))]
    todo = todo[:args.limit]
    print(f"{len(todo)} categories to do. The first one takes a few minutes. Ctrl+C pauses.", flush=True)
    failed, start = [], time.time()
    try:
        for i, cat in enumerate(todo, 1):
            if args.redo:
                (WORK / f"{cat['id']}.json").unlink(missing_ok=True)
            t0 = time.time()
            made = build(cat, model, args.target)
            errs, _ = check(made, cat["id"])
            if errs:
                failed.append(cat["id"])
                print(f"[{i}/{len(todo)}] {cat['id']}: NOT SAVED: " + "; ".join(errs[:3]), flush=True)
            else:
                save_category(made)
                total = rebuild_index()
                left = (time.time() - start) / i * (len(todo) - i) / 3600
                print(f"[{i}/{len(todo)}] {cat['id']}: {len(made['answers'])} answers in {time.time() - t0:.0f} s, about {left:.1f} hours left", flush=True)
                if args.push and i % 5 == 0:
                    push(total)
    except KeyboardInterrupt:
        print("\nPaused. Run the same command to carry on.")
    except OSError as e:
        print(f"\nLost contact with {model['server']} ({e}). Run the same command to carry on.")
    total = rebuild_index()
    print(f"index: {total} categories")
    if args.push:
        push(total)
    if failed:
        print(f"{len(failed)} need another go: python3 tools/generate.py --redo --only " + ",".join(failed))

if __name__ == "__main__":
    main()
