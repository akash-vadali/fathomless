"""Reads content/categories.txt."""
import re
from common import ROOT, norm

def slug(text):
    t = norm(text)
    words = [w for w in t.split() if w not in {"a", "an", "the", "of", "or", "and", "in", "with", "that", "is", "from", "for", "to", "s"}]
    return re.sub(r"[^a-z0-9]+", "-", "-".join(words))[:48].strip("-")

def categories():
    out, subject = [], None
    for line in (ROOT / "content" / "categories.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("["):
            subject = line.strip("[]")
            continue
        what, _, rule = (p.strip() for p in line.partition("|"))
        out.append({"id": slug(what), "subject": subject, "prompt": "Name " + what, "rule": rule})
    return out
