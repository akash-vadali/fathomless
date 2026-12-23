#!/usr/bin/env python3
"""Ask your local Qwen for the answers to every category in content/categories.txt.

    python3 tools/generate.py --limit 2       try it on the next 2 categories
    python3 tools/generate.py --push          do them all, uploading to GitHub as it goes
    python3 tools/generate.py --target 300    aim for fewer answers each, which is much quicker
    python3 tools/generate.py --only us-state --redo

It aims for 1,000 answers in each category and stops early where that many do not exist.
Stop it at any time with Ctrl+C and run it again: every model reply is kept in work/,
so it carries on from the exact step where it stopped.
"""
import argparse, json, random, subprocess, sys, time
import qwen
from catlist import categories
from common import CATS, ROOT, norm, rebuild_index, save_category
from validate import check

WORK = ROOT / "work"
RAW = ["plankton", "schooler", "rare", "deep"]
STR = {"type": "string", "maxLength": 60}
LIST = {"type": "object", "additionalProperties": False, "required": ["answers"], "properties": {"answers": {"type": "array", "items": STR, "maxItems": 45}}}
def grades(n):
    """One number per answer, named by position, so the model cannot lose its place in the list."""
    keys = [str(i + 1) for i in range(n)]
    return {"type": "object", "additionalProperties": False, "required": keys, "properties": {k: {"type": "integer", "minimum": 0, "maximum": 10} for k in keys}}
ALIASES = {"type": "object", "additionalProperties": False, "required": ["results"], "properties": {"results": {"type": "array", "maxItems": 15, "items": {
    "type": "object", "additionalProperties": False, "required": ["n", "other_names"], "properties": {"n": {"type": "integer"}, "other_names": {"type": "array", "maxItems": 4, "items": STR}}}}}}
PICK = {"type": "object", "additionalProperties": False, "required": ["n"], "properties": {"n": {"type": "integer"}}}

WRITER = "You write answer lists for a trivia game. Only give real, correct answers that satisfy the category and its rule. Never invent anything. If you run out of real answers, give fewer. Give each answer's usual English name only, with no explanation, numbering or brackets."
CHECKER = "You are a strict fact checker for a trivia game. Give every numbered answer a number from 0 to 10. 0 = not a real, correct answer to the category under its rule, or you do not positively recognise it. 1 to 10 = correct, and this is how many out of 10 ordinary adults would think of it or know it: 10 everyone, 7 well known, 5 a keen quizzer, 3 an enthusiast, 1 specialists only. The list contains made-up and wrong entries, so do not assume an answer is right."
ASKS = [  # (tier hint, how many times, request)
    ("plankton", 1, "the 10 answers that most people would say first"),
    ("schooler", 1, "35 well-known answers just past the most obvious ones"),
    ("rare", 2, "40 answers that a keen quiz player would know but most casual players would skip"),
    ("deep", 2, "45 obscure but real answers that only an enthusiast would know"),
]
LETTERS = "SCMBPATDRHGFLWKNEOVIJYZUQX"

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
                reply = qwen.ask(self.model, system, json.dumps({**self.head, **body}, ensure_ascii=False), schema, 600, temperature + attempt * 0.2, tokens)
                break
            except (ValueError, KeyError) as e:  # cut off or malformed: try again a little differently
                print(f"    {step}: unreadable reply, retrying ({type(e).__name__})")
        else:
            reply = {}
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

def build(cat, model, target=1000):
    job, found = Job(cat, model), {}          # norm -> [name, tier hint]
    def add(names, hint):
        before = len(found)
        for name in map(clean, names or []):
            if usable(name) and norm(name) not in found and norm(name).rstrip("s") not in found and norm(name) + "s" not in found:
                found[norm(name)] = [name, hint]
        return len(found) - before
    for tier, times, what in ASKS:
        for i in range(times):
            r = job.ask(f"{tier}{i}", WRITER, {"request": f"Give {what}.", "do_not_repeat": [v[0] for v in found.values()][-160:]}, LIST, 0.3 + i * 0.15)
            if add(r.get("answers"), tier) < 4 and i:
                break
    # Then go through the alphabet: asking by first letter is what gets a model past its favourite answers.
    goal, letters, fresh, asked = int(target * 1.2), LETTERS, 0, 0     # a little over, since the check below removes some
    for sweep in range(4):
        again = ""
        for letter in letters:
            if len(found) >= goal or (asked == 6 and fresh < 8):       # enough, or this category is simply a small one
                again = ""
                break
            known = [v[0] for k, v in found.items() if k[:1] == letter.lower()]
            r = job.ask(f"letter{letter}{sweep}", WRITER, {"request": f"Give up to 45 more answers that start with the letter {letter}, from familiar to very obscure. Give fewer if there are not that many real ones.", "do_not_repeat": known[-220:]}, LIST, 0.35 + sweep * 0.15)
            new = add(r.get("answers"), "sweep")
            asked += 1
            fresh += new
            if new >= 10:
                again += letter
        letters = again
        if not letters:
            break
    jokes = job.ask("clever", WRITER.replace("Only give real, correct answers that satisfy the category and its rule. Never invent anything.", ""),
                    {"request": "Give 6 short joke answers: puns, wordplay or overly literal things that technically fit the wording. One to four words each. Clean humour."}, LIST, 0.8, 300)
    wrong = job.ask("wrong", "You help write a trivia game.", {"request": "Give up to 8 tempting wrong answers: things players often believe fit this category but which do not."}, LIST, 0.3, 400)
    rejects = [clean(x) for x in wrong.get("answers") or [] if usable(clean(x))]

    # Second opinion: the model grades its own list blind. The list is mixed up, so the order gives nothing away.
    rows, kept = list(found.values()), []
    random.Random(cat["id"]).shuffle(rows)
    for c, part in enumerate(chunks(rows, 20)):
        r = job.ask(f"grade{c}:{len(rows)}", CHECKER, {"answers": [f"{i + 1}. {v[0]}" for i, v in enumerate(part)]}, grades(len(part)), 0, 300)
        for i, (name, hint) in enumerate(part):
            fame = r.get(str(i + 1))
            if isinstance(fame, int) and 1 <= fame <= 10:
                kept.append({"a": name, "hint": hint, "fame": fame})
    bad = {norm(x) for x in rejects}
    kept = [k for k in kept if norm(k["a"]) not in bad]

    # Rank by rarity: how famous the check says it is, blended with where the model listed it.
    base = {"plankton": 10, "schooler": 7.5, "rare": 4.5, "deep": 2}
    for k in kept:
        k["score"] = k["fame"] if k["hint"] == "sweep" else (k["fame"] + base[k["hint"]]) / 2
    kept.sort(key=lambda k: (-k["score"], norm(k["a"])))
    kept = kept[:target]
    top = [k for k in kept if k["hint"] == "plankton"][:10]
    top += [k for k in kept if k not in top][:max(0, 6 - len(top))]
    rest = [k for k in kept if k not in top]
    room = {"schooler": max(15, len(kept) * 8 // 100), "rare": max(25, len(kept) * 20 // 100)}   # so broad categories are mostly deep cuts
    for k in top:
        k["t"] = "plankton"
    for k in rest:
        k["t"] = next((t for t, least in (("schooler", 6.5), ("rare", 3.5)) if k["score"] >= least and room[t] > 0), "deep")
        if k["t"] in room:
            room[k["t"]] -= 1
    third = max(1, len(rest) // 3)            # small categories: make sure no tier is empty
    if rest and {k["t"] for k in rest} != {"schooler", "rare", "deep"}:
        for i, k in enumerate(rest):
            k["t"] = "schooler" if i < third else "rare" if i < 2 * third else "deep"

    # The gem: obscure enough to be special, known enough that somebody will get it.
    pool = [k for k in rest if k["t"] == "deep" and k["fame"] >= 2][:25] or [k for k in rest if k["t"] == "deep"][:25] or rest[-10:]
    if pool:
        r = job.ask(f"gem:{len(pool)}", "You help write a trivia game.", {"request": "Pick the number of the single most satisfying answer to be the hidden gem: rare, certainly correct, memorable and fun to say.", "answers": [f"{i + 1}. {k['a']}" for i, k in enumerate(pool)]}, PICK, 0, 40)
        n = r.get("n", 1)
        pool[n - 1 if isinstance(n, int) and 1 <= n <= len(pool) else 0]["t"] = "gem"

    names = {norm(k["a"]) for k in kept} | {norm(x) for x in rejects}
    answers = [{"a": k["a"], "t": k["t"]} for k in kept]
    for j in map(clean, jokes.get("answers") or []):
        if usable(j) and norm(j) not in names:
            names.add(norm(j)); answers.append({"a": j, "t": "clever"})
    known = ([a for a in answers if a["t"] in ("plankton", "clever", "gem", "schooler")] + [a for a in answers if a["t"] in ("rare", "deep")])[:240]
    for c, part in enumerate(chunks(known, 15)):   # other names matter most for the answers people really type
        r = job.ask(f"alias{c}:{len(known)}", "You help a trivia game recognise answers.", {"request": "For each numbered answer give other names a player might type for exactly the same thing: synonyms, short forms and common misspellings. Leave the list empty if there are none. Never give a different thing.", "answers": [f"{i + 1}. {a['a']}" for i, a in enumerate(part)]}, ALIASES, 0, 1200)
        for x in r.get("results") or []:
            n = x.get("n", 0)
            if not 1 <= n <= len(part):
                continue
            for al in map(clean, x.get("other_names") or []):
                if usable(al) and norm(al) not in names and norm(al) + "s" not in names and norm(al).rstrip("s") not in names:
                    names.add(norm(al)); part[n - 1].setdefault("x", []).append(al)
    order = {t: i for i, t in enumerate(["plankton", "clever", "schooler", "rare", "deep", "gem"])}
    answers.sort(key=lambda a: order[a["t"]])
    return {"id": cat["id"], "subject": cat["subject"], "prompt": cat["prompt"], "rule": cat["rule"], "source": model["model"], "rejects": rejects, "answers": answers}

def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)

def push(count):
    """Upload the finished categories. The live site then has them a minute or so later."""
    git("add", "data")
    if git("diff", "--cached", "--quiet", "--", "data").returncode == 0:
        return
    git("commit", "-m", f"Add answers: {count} categories", "--", "data")
    r = git("push")
    if r.returncode:
        git("pull", "--rebase")
        r = git("push")
    print("    uploaded to GitHub" if r.returncode == 0 else "    could not upload yet, will try again: " + (r.stderr.strip().splitlines() or ["?"])[-1], flush=True)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--only", help="comma-separated category ids")
    ap.add_argument("--target", type=int, default=1000, help="answers to aim for in each category")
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
    print(f"Using {model['model']} on {model['server']} (size {model['size']}, {model['quant']})")
    WORK.mkdir(exist_ok=True)
    todo, only = categories(), set(filter(None, (args.only or "").split(",")))
    unknown = only - {c["id"] for c in todo}
    if unknown:
        sys.exit("No such category: " + ", ".join(sorted(unknown)))
    todo = [c for c in todo if (c["id"] in only if only else not (CATS / f"{c['id']}.json").exists())]
    todo = todo[:args.limit]
    failed, start = [], time.time()
    try:
        for i, cat in enumerate(todo, 1):
            if args.redo:
                (WORK / f"{cat['id']}.json").unlink(missing_ok=True)
            t0 = time.time()
            done = build(cat, model, args.target)
            errs, _ = check(done, cat["id"])
            if errs:
                failed.append(cat["id"])
                print(f"[{i}/{len(todo)}] {cat['id']}: NOT SAVED: " + "; ".join(errs[:3]))
            else:
                save_category(done)
                total = rebuild_index()
                if args.push and i % 5 == 0:
                    push(total)
                left = (time.time() - start) / i * (len(todo) - i) / 60
                print(f"[{i}/{len(todo)}] {cat['id']}: {len(done['answers'])} answers in {time.time() - t0:.0f} s, about {left / 60:.1f} hours left", flush=True)
    except KeyboardInterrupt:
        print("\nStopped. Run the same command to carry on.")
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
