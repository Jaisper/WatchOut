"""DBA-annonceudkast (specs/014): tjek af sell/<id>.json, som /sell-watch skriver."""
from __future__ import annotations

import json
import re
from pathlib import Path

HEADLINE_MAX = 70
CONFIDENCE = {"low", "medium", "high"}
# Personlige oplysninger må ikke stå i annoncen (spec R5): telefonnumre og e-mails fanges her.
PII = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+|(?<!\d)(?:\+45[ ]?)?(?:\d{2}[ ]?){3}\d{2}(?!\d)")


def check_draft(d: dict, watch_ids: set[str], media_root: Path | None = None) -> list[str]:
    """Returnerer fejl i et udkast; tom liste = i orden."""
    errs: list[str] = []
    if not isinstance(d, dict):
        return ["udkastet skal være et JSON-objekt"]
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
    if not isinstance(body, str) or len(body.strip()) < 200:
        errs.append("body mangler eller er for kort (min. 200 tegn)")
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
        elif not nums[0] <= nums[1] <= nums[2]:
            errs.append("price skal opfylde low ≤ ask ≤ high")
        if p.get("confidence") not in CONFIDENCE:
            errs.append("price.confidence skal være low, medium eller high")
        if not isinstance(p.get("reasoning"), str) or not p["reasoning"].strip():
            errs.append("price.reasoning mangler")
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


def check_file(path: Path, watch_ids: set[str], root: Path) -> list[str]:
    try:
        d = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        return [f"kan ikke læse {path}: {e}"]
    errs = check_draft(d, watch_ids, root)
    if path.stem != d.get("id"):
        errs.append(f"filnavnet skal være sell/{d.get('id')}.json")
    return errs
