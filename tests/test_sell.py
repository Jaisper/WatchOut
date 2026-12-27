"""DBA-annonceudkast (specs/014)."""
import json

from watchout import content as C
from watchout.sell import check_draft, check_file

IDS = {"seiko-pogue"}


def draft(**kw):
    d = {
        "id": "seiko-pogue", "created": "2026-12-27", "headline": "Seiko Pogue 6139 fra 1971 – flot og nyserviceret",
        "body": "Flot Seiko 6139 'Pogue' fra 1971. " * 10,
        "price": {"ask": 4500, "low": 4000, "high": 5200, "confidence": "medium", "reasoning": "Tre sammenlignelige på DBA."},
        "comparables": [{"title": "Seiko Pogue", "price": 4400, "url": "https://www.dba.dk/seiko-pogue/id-1/"}],
        "category": "Ure", "images": [],
    }
    d.update(kw)
    return d


def test_valid_draft():
    assert check_draft(draft(), IDS) == []


def test_headline_length_and_price_order():
    errs = check_draft(draft(headline="x" * 71, price={"ask": 5000, "low": 6000, "high": 7000,
                                                        "confidence": "low", "reasoning": "r"}), IDS)
    assert any("headline" in e for e in errs) and any("low ≤ ask ≤ high" in e for e in errs)


def test_rejects_pii_unknown_watch_and_foreign_links():
    d = draft(id="nope", body="Ring på 12 34 56 78 eller skriv til a@b.dk. " * 6,
              comparables=[{"title": "x", "url": "https://evil.example/"}])
    errs = check_draft(d, IDS)
    assert any("ukendt ur-id" in e for e in errs)
    assert any("telefonnummer eller e-mail" in e for e in errs)
    assert any("sammenlignelig" in e for e in errs)


def test_check_file_name_and_images(tmp_path):
    c = C.load()
    w = next(w for w in c.watches if w.get("image"))
    p = tmp_path / f"{w['id']}.json"
    p.write_text(json.dumps(draft(id=w["id"], images=[w["image"], "media/missing.jpg"])), encoding="utf-8")
    errs = check_file(p, {w["id"]}, c.root)
    assert errs == ["billedet findes ikke: media/missing.jpg"]
