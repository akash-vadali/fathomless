#!/usr/bin/env python3
"""Check every category file. Exit code 1 if anything is wrong.

    python3 tools/validate.py            all categories
    python3 tools/validate.py --expect 500
"""
import argparse, re, sys
from collections import Counter
from common import CATS, ROOT, STANDINS, TIERS, current, load, norm

def check(cat, filename):
    errs, warns = [], []
    for k in ("id", "subject", "prompt", "rule", "answers"):
        if not cat.get(k):
            errs.append(f"missing {k}")
    if errs:
        return errs, warns
    if cat["id"] != filename:
        errs.append("id does not match the file name")
    if not re.search(r"\bname\b", cat["prompt"], re.I):
        warns.append("prompt does not say 'Name ...'")
    count = Counter(a.get("t") for a in cat["answers"])
    for t in count:
        if t not in TIERS:
            errs.append(f"unknown tier {t!r}")
    for t in TIERS:
        if not count[t]:
            errs.append(f"no {t} answer")
    if count["gem"] > 1:
        errs.append(f"{count['gem']} gems, need exactly 1")
    if not 5 <= count["plankton"] <= 10:
        errs.append(f"{count['plankton']} plankton answers, need 5 to 10")
    owner = {}
    for a in cat["answers"]:
        name = a.get("a", "")
        if not norm(name) or len(name) > 60 or name != name.strip() or re.search(r"[\n<>{}\[\]]|\betc\b|\bN/A\b", name):
            errs.append(f"malformed answer {name!r}")
            continue
        mine = {norm(x) for x in [name, *a.get("x", [])]}
        for key in mine:
            if not key:
                errs.append(f"empty alias on {name!r}")
            elif key in owner:
                errs.append(f"duplicate {key!r}: {owner[key]} / {name}")
            else:
                owner[key] = name
    for key in list(owner):  # singular/plural twins the exact check misses
        if len(key) > 2 and key + "s" in owner and owner[key] != owner[key + "s"]:
            errs.append(f"duplicate (plural): {owner[key]} / {owner[key + 's']}")
    for r in cat.get("rejects", []):
        if norm(r) in owner:
            errs.append(f"wrong answer {r!r} is on the accepted list")
    if len(cat["answers"]) >= 100 and count["deep"] * 2 < len(cat["answers"]) * 0.8:
        warns.append("broad category but under 40% deep cuts")
    return errs, warns

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--expect", type=int)
    args = ap.parse_args()
    old = 0
    bad, seen, total, tiers = 0, {}, 0, Counter()
    files = sorted(CATS.glob("*.json"))
    spare = sorted(STANDINS.glob("*.json"))
    for f in files + spare:
        try:
            cat = load(f)
        except ValueError as e:
            print(f"FAIL {f.stem}: not valid JSON ({e})"); bad += 1; continue
        if not current(cat):
            old += 1; continue           # the game skips these too
        errs, warns = check(cat, f.stem)
        key = norm(cat.get("prompt", ""))
        if key in seen and seen[key] != f.stem:
            errs.append(f"same prompt as {seen[key]}")
        seen[key] = f.stem
        total += len(cat.get("answers", [])); tiers.update(a.get("t") for a in cat.get("answers", []))
        for e in errs: print(f"FAIL {f.stem}: {e}")
        for w in warns: print(f"warn {f.stem}: {w}")
        bad += bool(errs)
    index = {r["id"] for r in load(ROOT / "data" / "index.json")}
    if index != {f.stem for f in files}:
        print("FAIL index.json does not match the category files"); bad += 1
    if spare and {r["id"] for r in load(ROOT / "data" / "standins.json")} != {f.stem for f in spare}:
        print("FAIL standins.json does not match the stand-in files"); bad += 1
    if args.expect and len(files) - old != args.expect:
        print(f"FAIL expected {args.expect} categories, found {len(files) - old}"); bad += 1
    print(f"{len(files)} categories and {len(spare)} stand-ins, {total} answers, " + ", ".join(f"{t} {tiers[t]}" for t in TIERS))
    if old: print(f"{old} made by an older generator: skipped by the game, and redone on the next run of tools/generate.py")
    print("FAILED" if bad else "PASSED")
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main())
