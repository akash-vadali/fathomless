#!/usr/bin/env python3
"""Play Fathomless on this computer, with your local Qwen judging unlisted answers.

    python3 play.py
    python3 play.py --phone     also open it to phones on your Wi-Fi, judged by this computer's Qwen
"""
import argparse, ipaddress, json, re, socket, sys, threading, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "tools"))
import qwen
from common import find_category
from judge import judge

MODEL, BUSY, LAN = None, threading.Lock(), None

def lan_address():
    """This computer's address on the home network. No data is sent."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
        except OSError:
            return None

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
        hosts = {f"localhost:{port}", f"127.0.0.1:{port}"} | ({f"{LAN}:{port}"} if LAN else set())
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
            cat = find_category(cid)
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
    ap.add_argument("--phone", action="store_true", help="let phones on your home network play too")
    args = ap.parse_args()
    MODEL = qwen.find()
    print(f"Judge: {MODEL['model']} on {MODEL['server']}" if MODEL else "No Qwen model found, so only listed answers will count. Start Ollama or LM Studio and run this again.")
    if args.phone:
        LAN = lan_address()
        if not LAN or not ipaddress.ip_address(LAN).is_private or LAN.startswith("127."):
            sys.exit("No home network found. Connect this computer to Wi-Fi and try again.")
    server = ThreadingHTTPServer((LAN and "0.0.0.0" or "127.0.0.1", args.port), Handler)
    url = f"http://localhost:{args.port}/"
    print(f"Fathomless is at {url}  (Ctrl+C to stop)")
    if LAN:
        print(f"On a phone on the same Wi-Fi, open http://{LAN}:{args.port}/  (anyone on that Wi-Fi can; allow it if your firewall asks)")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
