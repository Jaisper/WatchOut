"""Kommandolinje: `watchout validate`, `watchout build [--out _site]`, `watchout serve`, `watchout unrated`, `watchout rerank`."""
from __future__ import annotations

import argparse
import functools
import http.server
from pathlib import Path

from . import content as C
from . import rating as R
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
    r = sub.add_parser("rerank", help="Genberegn score og rang i claude-rating.yaml (specs/010)")
    r.add_argument("--note", help="Linje til filens historik-kommentar")
    sub.add_parser("unrated", help="Vis ure uden Claude-rating (specs/010)")
    a = ap.parse_args(argv)

    if a.cmd == "unrated":
        print("\n".join(R.unrated(C.load())))
        return 0
    if a.cmd == "rerank":
        for e in R.rerank_file(C.load().root / "content" / "claude-rating.yaml", a.note):
            print(f"{e['id']}: #{e['rank']} ({e['history']}/{e['rarity']}/{e['quality']} = {e['score']})")
        return 0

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
