#!/usr/bin/env python3
"""Pick random generated answers to fact-check by hand.

    python3 tools/sample.py 100 --seed 1
"""
import argparse, random
from common import all_categories
ap = argparse.ArgumentParser(); ap.add_argument("n", type=int, nargs="?", default=100); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--all", action="store_true", help="include hand-written categories")
a = ap.parse_args()
pool = [(c["prompt"], x["t"], x["a"], c["id"]) for c in all_categories() if a.all or c.get("source") != "hand" for x in c["answers"] if x["t"] != "clever"]
for p, t, name, cid in random.Random(a.seed).sample(pool, min(a.n, len(pool))):
    print(f"{cid}\t{p}\t{t}\t{name}")
