#!/usr/bin/env python3
"""Runs the generator in a scratch copy against a fake model that lies, repeats itself and dies half-way. No real model is used."""
import json, os, re, shutil, subprocess, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
CALLS, DIE = [0], [10**9]
class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, o):
        b = json.dumps(o).encode(); self.send_response(200); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self): self.out({"models": [{"name": "qwen-fake"}]})
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); CALLS[0] += 1
        if CALLS[0] > DIE[0]: self.connection.close(); return
        u, props = json.loads(req["messages"][1]["content"]), req["format"]["properties"]; ask = u.get("request", "")
        if "answers" in props:
            kind = "Joke" if "joke" in ask else "Wrong" if "wrong" in ask else "Real"
            if kind == "Real": n = len(u["do_not_repeat"]); r = [f"Real {chr(65 + k // 26 % 26)}{chr(65 + k % 26)}q{k}" for k in range(max(0, n - 2), n + 20)] + ["Fake thing %d" % n, "Wrong 1", "Bad (note)", "", "real aaq0"]
            else: r = [f"{kind} {k}" for k in range(5)]
            r = {"answers": r}
        elif "n" in props: r = {"n": 999}
        else:
            rows = [re.sub(r"^\d+\. ", "", a) for a in u["answers"]]
            if "correct" in json.dumps(props): r = {"results": [{"n": i + 1, "correct": "no" if "Fake" in a else "yes", "fame": 1 + i % 10} for i, a in enumerate(rows)]}
            else: r = {"results": [{"n": i + 1, "other_names": [a + " alt", "shared alias", "Wrong 2"]} for i, a in enumerate(rows)] + [{"n": 77, "other_names": ["x"]}]}
        self.out({"message": {"content": json.dumps(r)}})
srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake); threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = 0
def ok(name, c, x=""):
    global bad; bad += not c; print(("ok   " if c else "FAIL ") + name, x)
with tempfile.TemporaryDirectory() as tmp:
    d = Path(tmp) / "f"; shutil.copytree(ROOT, d, ignore=shutil.ignore_patterns(".git", "work"))
    env = {**os.environ, "OLLAMA_HOST": f"127.0.0.1:{srv.server_port}"}
    run = lambda *a: subprocess.run([sys.executable, *a], cwd=d, env=env, capture_output=True, text=True, timeout=50)
    ids = json.loads(run("-c", "import sys,json;sys.path.insert(0,'tools');from catlist import categories;print(json.dumps([c['id'] for c in categories()]))").stdout)
    two = ",".join(ids[:2])
    DIE[0] = 9; r = run("tools/generate.py", "--only", two); ok("a dead model stops it cleanly", "Lost contact" in r.stdout and not (d / f"data/categories/{ids[0]}.json").exists(), r.stderr[-300:])
    kept = CALLS[0] - 1; CALLS[0] = 0; DIE[0] = 10**9; r = run("tools/generate.py", "--only", ids[0]); first = CALLS[0]
    r2 = run("tools/generate.py", "--only", ids[1]); CALLS[0] = 0; run("tools/generate.py", "--only", ids[0]); ok("replies are reused after a restart", CALLS[0] == 0, f"{first} new calls after {kept} kept")
    c = json.loads((d / f"data/categories/{ids[0]}.json").read_text()); names = [a["a"] for a in c["answers"]]
    ok("exactly one gem even when the pick is nonsense", sum(a["t"] == "gem" for a in c["answers"]) == 1)
    ok("answers the checker refused are gone", not any("Fake" in n for n in names)); ok("known wrong answers are gone", "Wrong 1" not in names and "Wrong 1" in c["rejects"])
    ok("shared alias goes to one answer only", sum("shared alias" in a.get("x", []) for a in c["answers"]) <= 1); ok("validator passes on the result", run("tools/validate.py").returncode == 0, f"{len(names)} answers")
    s = json.loads((d / f"data/categories/{ids[1]}.json").read_text()); s["answers"].append({"a": "Second", "t": "gem"}); (d / f"data/categories/{ids[1]}.json").write_text(json.dumps(s)); v = run("tools/validate.py"); ok("validator catches a second gem", v.returncode == 1 and "2 gems" in v.stdout)
sys.exit(1 if bad else 0)
