"""Shared by every tool: tiers, text normalising, and reading/writing category files."""
import json, re, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATS = ROOT / "data" / "categories"
STANDINS = ROOT / "data" / "standins"   # used by the game only while CATS has no file of the same name
VERSION = 2   # of tools/generate.py. Model-made categories from older versions are not used by the game
TIERS = ["plankton", "clever", "schooler", "rare", "deep", "gem"]
_SPECIAL = str.maketrans({"ø": "o", "ł": "l", "đ": "d", "ð": "d", "æ": "ae", "œ": "oe", "ß": "ss", "þ": "th", "ı": "i"})

def norm(text):
    """Must stay identical to norm() in js/match.js (tests/parity.mjs checks it)."""
    t = unicodedata.normalize("NFKD", text.lower().translate(_SPECIAL))
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r"['’‘`´.]", "", t).replace("&", " and ").replace("#", " sharp ").replace("+", " plus ")
    t = re.sub(r"[^\w]+|_", " ", t).strip()
    t = re.sub(r"^(the|a|an) (?=.)", "", t)
    return re.sub(r"\bsaint\b", "st", t)

def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))

def all_categories():
    return [load(p) for p in sorted(CATS.glob("*.json"))]

def current(cat):
    """Written by hand, or made by this version of the generator."""
    return cat.get("source") == "hand" or cat.get("v", 1) >= VERSION

def find_category(cid):
    main, spare = CATS / f"{cid}.json", STANDINS / f"{cid}.json"
    return load(main if main.exists() and (current(load(main)) or not spare.exists()) else spare)

def save_category(cat, folder=CATS):
    folder.mkdir(parents=True, exist_ok=True)
    head = {k: v for k, v in cat.items() if k != "answers"}
    rows = ",\n".join("  " + json.dumps(a, ensure_ascii=False) for a in cat["answers"])
    body = json.dumps(head, ensure_ascii=False, indent=1)[:-2] + ',\n "answers": [\n' + rows + "\n ]\n}\n"
    tmp = folder / (cat["id"] + ".tmp")
    tmp.write_text(body, encoding="utf-8")
    tmp.replace(folder / (cat["id"] + ".json"))

def rebuild_index(folder=CATS, name="index.json"):
    cats = [load(p) for p in sorted(folder.glob("*.json"))]
    rows = [{"id": c["id"], "prompt": c["prompt"], "subject": c["subject"], "n": len(c["answers"]), **({"v": c["v"]} if "v" in c else {} if c.get("source") == "hand" else {"v": 1})} for c in cats]
    text = "[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n"
    (ROOT / "data" / name).write_text(text, encoding="utf-8")
    return len(rows)
