#!/usr/bin/env python3
"""Ask your local Qwen for the answers to every category in content/categories.txt.

    python3 tools/generate.py                 do everything that is not done yet
    python3 tools/generate.py --limit 5       only the next 5, to try it out
    python3 tools/generate.py --only cheese,us-state --redo

Stop it at any time with Ctrl+C and run it again: every model reply is kept in work/,
so it carries on from the exact step where it stopped.
"""
import argparse, json, sys, time
import qwen
from catlist import categories
from common import CATS, ROOT, norm, rebuild_index, save_category
from validate import check

WORK = ROOT / "work"
RAW = ["plankton", "schooler", "rare", "deep"]
STR = {"type": "string", "maxLength": 60}
LIST = {"type": "object", "additionalProperties": False, "required": ["answers"], "properties": {"answers": {"type": "array", "items": STR, "maxItems": 45}}}
CHECKS = {"type": "object", "additionalProperties": False, "required": ["results"], "properties": {"results": {"type": "array", "maxItems": 15, "items": {
    "type": "object", "additionalProperties": False, "required": ["n", "correct", "fame"], "properties": {
        "n": {"type": "integer"}, "correct": {"type": "string", "enum": ["yes", "no", "unsure"]}, "fame": {"type": "integer", "minimum": 1, "maximum": 10}}}}}}
ALIASES = {"type": "object", "additionalProperties": False, "required": ["results"], "properties": {"results": {"type": "array", "maxItems": 15, "items": {
    "type": "object", "additionalProperties": False, "required": ["n", "other_names"], "properties": {"n": {"type": "integer"}, "other_names": {"type": "array", "maxItems": 4, "items": STR}}}}}}
PICK = {"type": "object", "additionalProperties": False, "required": ["n"], "properties": {"n": {"type": "integer"}}}

WRITER = "You write answer lists for a trivia game. Only give real, correct answers that satisfy the category and its rule. Never invent anything. If you run out of real answers, give fewer. Give each answer's usual English name only, with no explanation, numbering or brackets."
CHECKER = "You are a strict fact checker for a trivia game. For each numbered answer say whether it is a real, correct answer to the category under its rule: yes, no, or unsure if you do not positively recognise it. Many lists contain made-up or wrong entries, so do not assume they are right. fame: how many out of 10 ordinary adults would know that this is an answer (10 = everyone, 1 = specialists only)."
ASKS = [  # (step, tier hint, how many times, request)
    ("plankton", 1, "the 10 answers that most people would say first"),
    ("schooler", 1, "30 well-known answers just past the most obvious ones"),
    ("rare", 2, "35 answers that a keen quiz player would know but most casual players would skip"),
    ("deep", 4, "40 obscure but real answers that only an enthusiast would know"),
]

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

def build(cat, model):
    job, found = Job(cat, model), {}          # norm -> [name, tier hint]
    def add(names, hint):
        for name in map(clean, names or []):
            if usable(name) and norm(name) not in found and norm(name).rstrip("s") not in found and norm(name) + "s" not in found:
                found[norm(name)] = [name, hint]
    for tier, times, what in ASKS:
        for i in range(times):
            before = len(found)
            r = job.ask(f"{tier}{i}", WRITER, {"request": f"Give {what}.", "do_not_repeat": [v[0] for v in found.values()][-160:]}, LIST, 0.3 + i * 0.15)
            add(r.get("answers"), tier)
            if i and len(found) - before < 4:
                break                         # a small category has run dry
    jokes = job.ask("clever", WRITER.replace("Only give real, correct answers that satisfy the category and its rule. Never invent anything.", ""),
                    {"request": "Give 6 short joke answers: puns, wordplay or overly literal things that technically fit the wording. One to four words each. Clean humour."}, LIST, 0.8, 300)
    wrong = job.ask("wrong", "You help write a trivia game.", {"request": "Give up to 8 tempting wrong answers: things players often believe fit this category but which do not."}, LIST, 0.3, 400)
    rejects = [clean(x) for x in wrong.get("answers") or [] if usable(clean(x))]

    # Second opinion: the model grades its own list blind, without seeing the tier it gave.
    rows, kept = sorted(found.values(), key=lambda v: norm(v[0])), []   # sorted, so the order gives nothing away
    for c, part in enumerate(chunks(rows, 15)):
        r = job.ask(f"check{c}:{len(rows)}", CHECKER, {"answers": [f"{i + 1}. {v[0]}" for i, v in enumerate(part)]}, CHECKS, 0, 900)
        seen = {x.get("n"): x for x in r.get("results") or []}
        for i, (name, hint) in enumerate(part):
            v = seen.get(i + 1)
            if v and v["correct"] == "yes":
                kept.append({"a": name, "hint": hint, "fame": v["fame"]})
    bad = {norm(x) for x in rejects}
    kept = [k for k in kept if norm(k["a"]) not in bad]
    rejects = [x for x in rejects if norm(x) not in {norm(k["a"]) for k in kept}]

    # Tier = where the model listed it, blended with how famous it says the answer is.
    base = {"plankton": 9.5, "schooler": 7, "rare": 4, "deep": 1.5}
    for k in kept:
        k["score"] = base[k["hint"]] * 0.6 + k["fame"] * 0.4
    kept.sort(key=lambda k: -k["score"])
    top = [k for k in kept if k["hint"] == "plankton"][:10]
    top += [k for k in kept if k not in top][:max(0, 6 - len(top))]
    for i, k in enumerate(kept):
        k["t"] = "plankton" if k in top else "schooler" if k["score"] >= 5.4 else "rare" if k["score"] >= 3.1 else "deep"
    rest = [k for k in kept if k["t"] != "plankton"]
    for tier, share in (("deep", -3), ("rare", -6), ("schooler", 0)):   # small categories: make sure no tier is empty
        if rest and not any(k["t"] == tier for k in rest):
            for k in (rest[share:] if share == -3 else rest[share:share + 3] if share else rest[:3]):
                k["t"] = tier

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
    for c, part in enumerate(chunks(answers, 15)):
        r = job.ask(f"alias{c}:{len(answers)}", "You help a trivia game recognise answers.", {"request": "For each numbered answer give other names a player might type for exactly the same thing: synonyms, short forms and common misspellings. Leave the list empty if there are none. Never give a different thing.", "answers": [f"{i + 1}. {a['a']}" for i, a in enumerate(part)]}, ALIASES, 0, 1200)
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

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--only", help="comma-separated category ids")
    ap.add_argument("--redo", action="store_true", help="throw away earlier replies for the chosen categories")
    args = ap.parse_args()
    if args.redo and not args.only:
        sys.exit("--redo needs --only, so a whole run is never thrown away by accident")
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
            done = build(cat, model)
            errs, _ = check(done, cat["id"])
            if errs:
                failed.append(cat["id"])
                print(f"[{i}/{len(todo)}] {cat['id']}: NOT SAVED: " + "; ".join(errs[:3]))
            else:
                save_category(done)
                left = (time.time() - start) / i * (len(todo) - i) / 60
                print(f"[{i}/{len(todo)}] {cat['id']}: {len(done['answers'])} answers in {time.time() - t0:.0f} s, about {left:.0f} min left", flush=True)
    except KeyboardInterrupt:
        print("\nStopped. Run the same command to carry on.")
    except OSError as e:
        print(f"\nLost contact with {model['server']} ({e}). Run the same command to carry on.")
    print(f"index: {rebuild_index()} categories")
    if failed:
        print(f"{len(failed)} need another go: python3 tools/generate.py --redo --only " + ",".join(failed))

if __name__ == "__main__":
    main()
