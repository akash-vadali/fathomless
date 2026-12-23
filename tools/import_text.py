#!/usr/bin/env python3
"""Turn hand-written categories (content/*.txt) into the JSON the game reads.

    python3 tools/import_text.py content/starter.txt
"""
import re, sys
from common import TIERS, rebuild_index, save_category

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
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for path in sys.argv[1:]:
        for c in parse(open(path, encoding="utf-8").read()):
            save_category(c)
            print(f"{c['id']}: {len(c['answers'])} answers")
    print(f"index: {rebuild_index()} categories")
