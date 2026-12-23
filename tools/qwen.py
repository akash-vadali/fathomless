"""Find and talk to a Qwen model served on this computer. Standard library only.

    python3 tools/qwen.py      show which server and model were found
"""
import json, os, urllib.error, urllib.request

def _http(url, body=None, timeout=3):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data, {"Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # localhost never goes through a proxy
    with opener.open(req, timeout=timeout) as r:
        return json.loads(r.read())

def _ollama_base():
    h = os.environ.get("OLLAMA_HOST", "127.0.0.1:11434").replace("0.0.0.0", "127.0.0.1")
    h = h if "://" in h else "http://" + h
    return h.rstrip("/") if h.count(":") > 1 else h.rstrip("/") + ":11434"

def candidates():
    """Every model on every local server we can reach: dicts with server, base, api, model, size, quant."""
    out = []
    base = _ollama_base()
    try:
        for m in _http(base + "/api/tags")["models"]:
            d = m.get("details") or {}
            out.append({"server": "Ollama", "api": "ollama", "base": base, "model": m["name"],
                        "size": d.get("parameter_size", "?"), "quant": d.get("quantization_level", "?"),
                        "gb": round(m.get("size", 0) / 1e9, 1)})
    except Exception:
        pass
    try:  # LM Studio's own API also gives size details
        base = "http://127.0.0.1:1234"
        for m in _http(base + "/api/v0/models")["data"]:
            if m.get("type") in (None, "llm", "vlm"):
                out.append({"server": "LM Studio", "api": "openai", "base": base, "model": m["id"],
                            "size": "see name", "quant": m.get("quantization", "?"), "gb": None,
                            "loaded": m.get("state") == "loaded"})
    except Exception:
        pass
    for name, port in (("llama.cpp", 8080), ("vLLM", 8000), ("Jan", 1337)):
        try:
            base = f"http://127.0.0.1:{port}"
            for m in _http(base + "/v1/models")["data"]:
                out.append({"server": name, "api": "openai", "base": base, "model": m["id"], "size": "see name", "quant": "?", "gb": None})
        except Exception:
            pass
    return out

def find():
    """The Qwen model to use, or None. Set QWEN_MODEL to choose a particular one."""
    found, want = candidates(), os.environ.get("QWEN_MODEL")
    if want:
        return next((m for m in found if m["model"] == want), None)
    qwen = [m for m in found if "qwen" in m["model"].lower() and "embed" not in m["model"].lower()]
    qwen.sort(key=lambda m: (bool(m.get("loaded")), m["gb"] or 0), reverse=True)
    return qwen[0] if qwen else None

def ask(m, system, user, schema, timeout=60, temperature=0, max_tokens=200):
    """One chat turn forced into a JSON schema. Returns the parsed object."""
    msgs = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    if m["api"] == "ollama":
        body = {"model": m["model"], "messages": msgs, "stream": False, "format": schema, "think": False, "keep_alive": "30m",
                "options": {"temperature": temperature, "num_predict": max_tokens, "num_ctx": 8192}}
        try:
            text = _http(m["base"] + "/api/chat", body, timeout)["message"]["content"]
        except urllib.error.HTTPError as e:
            if e.code != 400:
                raise
            body.pop("think")  # models without a thinking switch refuse the field
            text = _http(m["base"] + "/api/chat", body, timeout)["message"]["content"]
    else:
        text = _http(m["base"] + "/v1/chat/completions", {
            "model": m["model"], "messages": msgs, "temperature": temperature, "max_tokens": max_tokens,
            "chat_template_kwargs": {"enable_thinking": False},
            "response_format": {"type": "json_schema", "json_schema": {"name": "reply", "strict": True, "schema": schema}},
        }, timeout)["choices"][0]["message"]["content"]
    return json.loads(text.rsplit("</think>", 1)[-1])

if __name__ == "__main__":
    for c in candidates():
        print(f"{c['server']}: {c['model']}  size {c['size']}  {c['quant']}" + (f"  {c['gb']} GB" if c["gb"] else ""))
    best = find()
    print("Using: " + (f"{best['model']} on {best['server']}" if best else "no Qwen model found"))
