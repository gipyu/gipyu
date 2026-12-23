"""Ask a local GIPYU Pro model one question using only Python's standard library."""

import argparse
from http.client import HTTPConnection, HTTPException
import json
import sys


def request(port, path, data=None):
    conn = HTTPConnection("127.0.0.1", port, timeout=200)
    try:
        if data is None:
            conn.request("GET", path)
        else:
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            conn.request("POST", path, body, {"Content-Type": "application/json"})
        response = conn.getresponse()
        result = json.load(response)
        if response.status != 200:
            detail = result.get("error", {}).get("message", "Request failed")
            raise RuntimeError(f"HTTP {response.status} · {detail}")
        return result
    finally:
        conn.close()


def chat(prompt, port=4672):
    model = request(port, "/v1/models")["data"][0]["id"]
    reply = request(port, "/v1/chat/completions", {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": 128,
        "temperature": 0,
        "stream": False,
    })
    choice = reply["choices"][0]
    if choice.get("finish_reason") == "length":
        raise RuntimeError("Output truncated. Increase max_tokens or shorten your question.")
    return choice["message"]["content"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4672)
    args = parser.parse_args()
    if not 1024 <= args.port <= 65535:
        parser.error("Choose a loopback port from 1024 to 65535.")
    prompt = input("Question · ") if sys.stdin.isatty() else sys.stdin.read()
    if not prompt.strip():
        parser.error("Enter a question.")
    try:
        print(chat(prompt.strip(), args.port))
    except (HTTPException, OSError, ValueError, RuntimeError, KeyError, IndexError, TypeError) as exc:
        sys.exit(f"GIPYU · {exc}")
