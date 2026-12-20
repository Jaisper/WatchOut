"""Claudes rating (specs/007, 010): find ure uden rating, og genberegn score og rang."""
from __future__ import annotations

import datetime as dt
from pathlib import Path

import yaml

from . import content as C


def score(e: dict) -> float | int:
    s = (e["history"] * 3.5 + e["rarity"] * 2.5 + e["quality"] * 2) / 0.8
    return int(s) if s == int(s) else round(s, 3)


def unrated(c: C.Content) -> list[str]:
    rated = {e["id"] for e in c.claude.get("watches", [])}
    return [w["id"] for w in c.watches if w["id"] not in rated]


def rerank(entries: list[dict]) -> list[dict]:
    """Score efter formlen, sortér efter score; ved lighed bevarer de eksisterende ure deres orden, nye ure kommer sidst."""
    for e in entries:
        e["score"] = score(e)
    entries.sort(key=lambda e: (-e["score"], e.get("rank") or 10**6))
    for n, e in enumerate(entries, 1):
        e["rank"] = n
    return entries


def rerank_file(path: Path, note: str | None = None) -> list[dict]:
    txt = path.read_text()
    head = txt[: txt.index("\nmethod:") + 1]
    d = yaml.safe_load(txt)
    new = [e["id"] for e in d["watches"] if not e.get("rank")]
    rerank(d["watches"])
    if note and new:  # ingen nye ure → ingen historik-linje
        head = head.rstrip("\n") + f"\n# {dt.date.today()} {note}\n"
    path.write_text(head + yaml.safe_dump({"method": d["method"], "watches": d["watches"]},
                                          allow_unicode=True, sort_keys=False, width=120))
    return [e for e in d["watches"] if e["id"] in new]
