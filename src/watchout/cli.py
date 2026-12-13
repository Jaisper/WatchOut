"""Kommandolinje: `watchout validate`, `watchout build [--out _site]`, `watchout serve`."""
from __future__ import annotations

import argparse
import functools
import http.server
from pathlib import Path

from . import content as C
from .build import build


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="watchout")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("validate", help="Validér content/ og media/")
    b = sub.add_parser("build", help="Byg det statiske site")
    b.add_argument("--out", default="_site")
    s = sub.add_parser("serve", help="Byg og server lokalt")
    s.add_argument("--out", default="_site")
    s.add_argument("--port", type=int, default=8000)
    a = ap.parse_args(argv)

    if a.cmd == "validate":
        errs = C.validate(C.load())
        for e in errs:
            print(e)
        print("OK" if not errs else f"{len(errs)} fejl")
        return 1 if errs else 0
    stats = build(Path(a.out))
    print(f"Bygget {a.out}: {stats['watches']} ure, {stats['pages']} sider, {stats['thumbs']} billeder")
    if a.cmd == "serve":
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=a.out)
        print(f"http://localhost:{a.port}/")
        http.server.ThreadingHTTPServer(("", a.port), handler).serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
