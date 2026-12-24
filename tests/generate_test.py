#!/usr/bin/env python3
"""Runs the generator in a scratch copy against a fake model that lies, pads, repeats itself and dies half-way. No real model is used."""
import json, os, re, shutil, subprocess, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
CALLS, DIE, WIKI = [0], [10**9], []
WORDS = [a + b for a in ("bram", "cor", "dun", "fel", "gor", "hap", "jul", "kel", "lom", "mir", "nav", "pol") for b in ("ade", "ick", "ona", "usk", "elm", "irt", "ovo", "yth", "ang", "ebb")]
class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, o):
        b = json.dumps(o).encode(); self.send_response(200); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if "/wiki" not in self.path: return self.out({"models": [{"name": "qwen-fake"}]})
        t = parse_qs(urlparse(self.path).query)["titles"][0].split("|"); WIKI.append(len(t))      # a page exists unless the name has "ick" in it; "...ade" is a redirect
        self.out({"query": {"redirects": [{"from": x, "to": x + " page"} for x in t if x.endswith("ade")], "pages": [{"title": x + " page" if x.endswith("ade") else x, **({"missing": True} if "ick" in x.lower() else {"pageid": 1})} for x in t]}})
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); CALLS[0] += 1
        if CALLS[0] > DIE[0]: self.connection.close(); return
        u, props = json.loads(req["messages"][1]["content"]), req["format"]["properties"]; ask = u.get("request", "")
        strip = lambda rows: [re.sub(r"^\d+\. ", "", a) for a in rows]
        if "answers" in props:
            if "joke" in ask: r = [f"Joke {k}" for k in range(5)]
            elif "NOT correct" in ask: r = ["Wrongun", "Falsey", "Eagle"]                       # Eagle is really a right answer
            else:
                have = set(u["do_not_repeat"]); new = [w.title() for w in WORDS if w.title() not in have]
                r = new[:26] + [f"Pine Cone Gall {w.title()}" for w in WORDS[:5]] + ["Fake thing", "Bad (note)", "", "bramade"] + (["Bull", "Bull mammal"] if not have else [])
            r = {"answers": r}
        elif "A" in props:
            have = set(u["do_not_repeat"]); r = {k: next((w.title() for w in WORDS if w[0] == k.lower() and w.title() not in have), "none") for k in props}
        elif "n" in props: r = {"n": 999}
        elif "pairs" in u: r = {str(i + 1): "yes" if p.endswith(" alt") else "no" for i, p in enumerate(u["pairs"])}
        elif props["1"]["type"] == "array": r = {str(i + 1): [a + " alt", "panther"] for i, a in enumerate(strip(u["answers"]))}
        else: r = {str(i + 1): {"is": "x", "fits": "no" if re.search("Fake|Wrong|False", a) else "yes", "known": 95 if a == "Eagle" else max(1, 90 - sum(map(ord, a)) % 90)} for i, a in enumerate(strip(u["answers"]))}
        self.out({"message": {"content": json.dumps(r)}})
srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake); threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = 0
def ok(name, c, x=""):
    global bad; bad += not c; print(("ok   " if c else "FAIL ") + name, x)
with tempfile.TemporaryDirectory() as tmp:
    d = Path(tmp) / "f"; shutil.copytree(ROOT, d, ignore=shutil.ignore_patterns(".git", "work", "vendor", "art"))
    env = {**os.environ, "OLLAMA_HOST": f"127.0.0.1:{srv.server_port}", "WIKI_API": f"http://127.0.0.1:{srv.server_port}/wiki"}
    run = lambda *a: subprocess.run([sys.executable, *a], cwd=d, env=env, capture_output=True, text=True, timeout=50)
    cat = lambda i: json.loads((d / f"data/categories/{i}.json").read_text())
    DIE[0] = 4; r = run("tools/generate.py", "--only", "tree"); ok("a dead model stops it cleanly", "Lost contact" in r.stdout and not (d / "data/categories/tree.json").exists(), r.stderr[-300:])
    CALLS[0] = 0; DIE[0] = 10**9; run("tools/generate.py", "--only", "tree"); first = CALLS[0]; CALLS[0] = 0; run("tools/generate.py", "--only", "tree"); ok("replies are reused after a restart", CALLS[0] == 0 and first > 5, f"{first} new calls")
    c = cat("tree"); names = [a["a"] for a in c["answers"]]; real = [a for a in c["answers"] if a["t"] != "clever"]; tiers = {t: sum(a["t"] == t for a in real) for t in ("plankton", "schooler", "rare", "deep", "gem")}
    ok("about 100 answers with a sensible spread", 80 <= len(real) <= 101 and tiers["deep"] > tiers["rare"] >= tiers["schooler"] and 6 <= tiers["plankton"] <= 10, tiers)
    ok("exactly one gem even when the pick is nonsense", tiers["gem"] == 1)
    ok("answers the checker refused are gone", "Fake thing" not in names)
    ok("a right answer offered as 'wrong' joins the answers", "Eagle" in names and "Eagle" not in c["rejects"] and "Wrongun" in c["rejects"])
    log = json.loads((d / "work/v2/tree.json").read_text()); kept = next(r for k, r in log.items() if k.startswith("pages:")); obscure = {v for k, r in log.items() if k.startswith("letters") for v in r.values()}
    low = {n for n in obscure if max(1, 90 - sum(map(ord, n)) % 90) <= 20}; ok("obscure answers with no Wikipedia page are gone", low - set(kept) and not (low - set(kept)) & set(names), sorted(low - set(kept)))
    r = run("-c", "import sys; sys.path.insert(0, 'tools'); import generate as g; print(sorted(g.has_page(['blue bramade', 'Tawny brick', 'Oak'] + ['Elm %d' % i for i in range(60)]))[-3:])"); ok("a redirect counts as a page, and long lists go in batches of 50", "'blue bramade'" in r.stdout and "brick" not in r.stdout and max(WIKI) == 50, r.stdout.strip() + r.stderr[-300:])
    ok("padding on one stem is cut back", sum(n.startswith("Pine Cone") for n in names) <= 2, sum(n.startswith("Pine Cone") for n in names))
    al = [x for a in c["answers"] for x in a.get("x", [])]; ok("only confirmed other names are kept", "panther" not in al and any(x.endswith(" alt") for x in al))
    run("tools/generate.py", "--only", "mammal"); m = cat("mammal"); mn = [a["a"] for a in m["answers"]]; ok("'Bull' and 'Bull mammal' are one answer", "Bull" not in mn and any("Bull" in a.get("x", []) for a in m["answers"]))
    ok("validator passes on the result", run("tools/validate.py").returncode == 0, run("tools/validate.py").stdout[-200:] if run("tools/validate.py").returncode else "")
    c["answers"].append({"a": "Second", "t": "gem"}); (d / "data/categories/tree.json").write_text(json.dumps(c)); v = run("tools/validate.py"); ok("validator catches a second gem", v.returncode == 1 and "2 gems" in v.stdout)
    for f in (d / "data/categories").glob("*.json"):
        if json.loads(f.read_text()).get("source") != "hand": f.unlink()
    shutil.rmtree(d / "work"); env["WIKI_API"] = "http://127.0.0.1:9/wiki"; r = run("tools/generate.py", "--only", "tree"); ok("with Wikipedia out of reach it carries on without the unchecked answers", "could not reach Wikipedia" in r.stdout and "answers in" in r.stdout, r.stdout[-200:]); (d / "data/categories/tree.json").unlink(missing_ok=True); env["WIKI_API"] = f"http://127.0.0.1:{srv.server_port}/wiki"
    old = {**m, "v": 1}; (d / "data/categories/mammal.json").write_text(json.dumps(old)); r = run("tools/generate.py", "--limit", "1"); ok("lists from the old generator are redone", cat("mammal").get("v") == 2)
    hub = Path(tmp) / "hub.git"; subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(hub)]); g = lambda *a, cwd=d: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *a], cwd=cwd, capture_output=True, text=True)
    g("init", "-q", "-b", "main"); g("config", "user.name", "t"); g("config", "user.email", "t@example.com"); g("add", "-A"); g("commit", "-qm", "x"); g("remote", "add", "origin", str(hub)); g("push", "-qu", "origin", "main"); before = g("ls-tree", "-r", "--name-only", "main", cwd=hub).stdout
    r = run("tools/generate.py", "--limit", "2", "--push"); files = g("ls-tree", "-r", "--name-only", "main", cwd=hub).stdout; ok("--push uploads finished categories, never the work folder", files.count("data/categories/") == before.count("data/categories/") + 2 and "work/" not in files, r.stdout[-300:] if "uploaded" not in r.stdout else "")
sys.exit(1 if bad else 0)
