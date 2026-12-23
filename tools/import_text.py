#!/usr/bin/env python3
"""Turn hand-written categories (content/*.txt) into the JSON the game reads.

    python3 tools/import_text.py content/starter.txt
"""
import re, sys
from catlist import categories
from common import CATS, STANDINS, TIERS, norm, rebuild_index, save_category

def parse(text):
    cat = None
    for no, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("=="):
            if cat:
                yield cat
            cid, _, subject = line[2:].partition("|")
            cat = {"id": cid.strip(), "subject": subject.strip(), "prompt": "", "rule": "", "source": "hand", "rejects": [], "answers": []}
            if not re.fullmatch(r"[a-z0-9-]+", cat["id"]):
                sys.exit(f"line {no}: id must be lower-case letters, digits and hyphens")
            continue
        key, _, value = line.partition(":")
        value = value.strip()
        if cat is None:
            sys.exit(f"line {no}: start a category with '== id | Subject'")
        if key in ("prompt", "rule"):
            cat[key] = value
        elif key == "rejects":
            cat["rejects"] = [v.strip() for v in value.split(";") if v.strip()]
        elif key in TIERS:
            for item in filter(None, (v.strip() for v in value.split(";"))):
                name, _, alias = item.partition(" = ")
                row = {"a": name.strip(), "t": key}
                if alias:
                    row["x"] = [a.strip() for a in alias.split(",") if a.strip()]
                cat["answers"].append(row)
        else:
            sys.exit(f"line {no}: unknown field '{key}'")
    if cat:
        yield cat

if __name__ == "__main__":
    paths = [a for a in sys.argv[1:] if a != "--standin"]
    standin = "--standin" in sys.argv
    if not paths:
        sys.exit(__doc__)
    listed = {norm(c["prompt"]): c["id"] for c in categories()}
    for path in paths:
        for c in parse(open(path, encoding="utf-8").read()):
            if standin:                      # must carry the id its replacement will have
                c["id"] = listed.get(norm(c["prompt"])) or sys.exit(f"{c['prompt']!r} is not in content/categories.txt")
            save_category(c, STANDINS if standin else CATS)
            print(f"{c['id']}: {len(c['answers'])} answers")
    print(f"index: {rebuild_index(STANDINS, 'standins.json') if standin else rebuild_index()} categories")
