#!/usr/bin/env python3
"""Play Fathomless on this computer, with your local Qwen judging unlisted answers.

    python3 play.py
"""
import argparse, json, re, sys, threading, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "tools"))
import qwen
from common import CATS, load
from judge import judge

MODEL, BUSY = None, threading.Lock()

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def reply(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def local(self):
        """Only pages served by this very server may use it, so no other website can reach your model."""
        port = self.server.server_address[1]
        hosts = {f"localhost:{port}", f"127.0.0.1:{port}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in hosts and (origin is None or origin.removeprefix("http://") in hosts)

    def do_GET(self):
        if not self.local():
            return self.reply(403, {"error": "local use only"})
        path = self.path.split("?")[0]
        if path == "/api/status":
            return self.reply(200, {"model": MODEL and MODEL["model"], "server": MODEL and MODEL["server"]})
        if "/." in path:
            return self.reply(404, {"error": "not found"})
        super().do_GET()

    def do_POST(self):
        if self.path != "/api/judge" or not self.local() or "application/json" not in self.headers.get("Content-Type", ""):
            return self.reply(403, {"error": "not allowed"})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 2000:
                raise ValueError
            req = json.loads(self.rfile.read(size))
            cid, text = req["id"], req["text"]
            if not (isinstance(text, str) and isinstance(cid, str) and re.fullmatch(r"[a-z0-9-]+", cid)):
                raise ValueError
            cat = load(CATS / f"{cid}.json")
        except (ValueError, KeyError, TypeError, OSError):
            return self.reply(400, {"error": "bad request"})
        if not MODEL:
            return self.reply(503, {"error": "no model"})
        try:
            with BUSY:
                self.reply(200, judge(cat, text, MODEL))
        except Exception as e:
            print("Qwen did not answer:", e)
            self.reply(502, {"error": "judge failed"})

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()
    MODEL = qwen.find()
    print(f"Judge: {MODEL['model']} on {MODEL['server']}" if MODEL else "No Qwen model found, so only listed answers will count. Start Ollama or LM Studio and run this again.")
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    url = f"http://localhost:{args.port}/"
    print(f"Fathomless is at {url}  (Ctrl+C to stop)")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
