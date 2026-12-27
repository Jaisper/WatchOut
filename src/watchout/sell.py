"""DBA-annoncer (specs/014): udkast fra /sell-watch og versionerede annoncer i sell/<id>.json.

- `sell/<id>.draft.json` – ét nyt udkast, skrevet af Claude i workflowet (kun det må agenten skrive).
- `sell/<id>.json` – alle versioner af urets annonce: `{"id", "versions": [...]}`, ældste først.
  En version er et udkast + `n` (1, 2, …), `source` ("claude" eller "edited") og `saved` (UTC, ISO 8601).
  En rettet version kan have `ask` (samlerens egen pris); `price` er altid Claudes forslag.
  Claude-versioner lægges til af `add_version` (workflowet); rettede versioner gemmes fra sitet.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

HEADLINE_MAX = 70
CONFIDENCE = {"low", "medium", "high"}
SOURCES = {"claude", "edited"}
DRAFT_KEYS = ("id", "created", "headline", "body", "price", "comparables", "category", "images")
# Personlige oplysninger må ikke stå i Claudes tekst (spec R5): telefonnumre og e-mails fanges her.
PII = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+|(?<!\d)(?:\+45[ ]?)?(?:\d{2}[ ]?){3}\d{2}(?!\d)")


def check_draft(d: dict, watch_ids: set[str], media_root: Path | None = None, source: str = "claude") -> list[str]:
    """Fejl i ét udkast/én version; tom liste = i orden. Samlerens egne rettelser tjekkes mildere."""
    errs: list[str] = []
    if not isinstance(d, dict):
        return ["udkastet skal være et JSON-objekt"]
    claude = source == "claude"
    if d.get("id") not in watch_ids:
        errs.append(f"ukendt ur-id: {d.get('id')!r}")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d.get("created", ""))):
        errs.append("created skal være ÅÅÅÅ-MM-DD")
    h = d.get("headline")
    if not isinstance(h, str) or not h.strip():
        errs.append("headline mangler")
    elif len(h) > HEADLINE_MAX:
        errs.append(f"headline er {len(h)} tegn (maks. {HEADLINE_MAX})")
    body = d.get("body")
    if not isinstance(body, str) or len(body.strip()) < (200 if claude else 1):
        errs.append("body mangler eller er for kort" + (" (min. 200 tegn)" if claude else ""))
    if claude:
        for k in ("headline", "body"):
            if isinstance(d.get(k), str) and PII.search(d[k]):
                errs.append(f"{k} ser ud til at indeholde telefonnummer eller e-mail")
    p = d.get("price")
    if not isinstance(p, dict):
        errs.append("price mangler")
    else:
        nums = [p.get(k) for k in ("low", "ask", "high")]
        if not all(isinstance(n, int) and n > 0 for n in nums):
            errs.append("price.low/ask/high skal være positive heltal (kr.)")
        elif claude and not nums[0] <= nums[1] <= nums[2]:
            errs.append("price skal opfylde low ≤ ask ≤ high")
        if p.get("confidence") not in CONFIDENCE:
            errs.append("price.confidence skal være low, medium eller high")
        if not isinstance(p.get("reasoning"), str) or not p["reasoning"].strip():
            errs.append("price.reasoning mangler")
    if "ask" in d and not (isinstance(d["ask"], int) and d["ask"] > 0):
        errs.append("ask (samlerens pris) skal være et positivt heltal")
    comps = d.get("comparables", [])
    if not isinstance(comps, list):
        errs.append("comparables skal være en liste")
    else:
        for c in comps:
            if not (isinstance(c, dict) and isinstance(c.get("title"), str)
                    and str(c.get("url", "")).startswith("https://www.dba.dk/")):
                errs.append(f"ugyldig sammenlignelig annonce: {c!r}"[:160])
    imgs = d.get("images", [])
    if not isinstance(imgs, list) or not all(isinstance(i, str) and i.startswith("media/") for i in imgs):
        errs.append("images skal være en liste af media/-stier")
    elif media_root is not None:
        errs += [f"billedet findes ikke: {i}" for i in imgs if not (media_root / i).is_file()]
    return errs


def check_ads(d: dict, watch_ids: set[str], media_root: Path | None = None) -> list[str]:
    """Fejl i en versioneret annoncefil."""
    if not isinstance(d, dict) or not isinstance(d.get("versions"), list) or not d["versions"]:
        return ["annoncefilen skal have en ikke-tom liste 'versions'"]
    errs = [] if d.get("id") in watch_ids else [f"ukendt ur-id: {d.get('id')!r}"]
    for i, v in enumerate(d["versions"], 1):
        if not isinstance(v, dict):
            errs.append(f"v{i}: skal være et objekt")
            continue
        if v.get("n") != i:
            errs.append(f"v{i}: n skal være {i}")
        if v.get("source") not in SOURCES:
            errs.append(f"v{i}: source skal være claude eller edited")
        if not isinstance(v.get("saved"), str) or not v["saved"].startswith(str(v.get("created", "?"))[:4]):
            errs.append(f"v{i}: saved mangler")
        if v.get("id") != d.get("id"):
            errs.append(f"v{i}: id skal være {d.get('id')!r}")
        errs += [f"v{i}: {e}" for e in check_draft(v, watch_ids, media_root, v.get("source", "claude"))]
    return errs


def check_file(path: Path, watch_ids: set[str], root: Path) -> list[str]:
    try:
        d = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        return [f"kan ikke læse {path}: {e}"]
    if path.name.endswith(".draft.json"):
        errs = check_draft(d, watch_ids, root)
        stem = path.name.removesuffix(".draft.json")
    else:
        errs = check_ads(d, watch_ids, root)
        stem = path.stem
    if isinstance(d, dict) and stem != d.get("id"):
        errs.append(f"filnavnet passer ikke til id {d.get('id')!r}")
    return errs


def add_version(draft_path: Path, now: datetime | None = None) -> dict:
    """Læg et nyt Claude-udkast til urets annoncefil (opretter den) og slet udkastfilen. Returnerer versionen."""
    d = json.loads(draft_path.read_text(encoding="utf-8"))
    ads_path = draft_path.with_name(f"{d['id']}.json")
    ads = json.loads(ads_path.read_text(encoding="utf-8")) if ads_path.exists() else {"id": d["id"], "versions": []}
    saved = (now or datetime.now(timezone.utc)).strftime("%Y-%m-%dT%H:%M:%SZ")
    v = {"n": len(ads["versions"]) + 1, "source": "claude", "saved": saved, **{k: d[k] for k in DRAFT_KEYS if k in d}}
    ads["versions"].append(v)
    ads_path.write_text(json.dumps(ads, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    draft_path.unlink()
    return v
