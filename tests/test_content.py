"""Indholdet er gyldigt og migreringen er komplet (specs/001)."""
import re

import pytest

from watchout import content as C


@pytest.fixture(scope="module")
def c():
    return C.load()


def test_content_is_valid(c):
    assert C.validate(c) == []


def test_collection_migrated_completely(c):
    # WordPress-tabellen havde 163 ure ved migreringen 2026-12-13 – må kun ændres bevidst
    assert len(c.watches) >= 160
    assert all(w.get("image") for w in c.watches), "alle ure i samlingen skal have et billede"


def test_ids_are_stable_slugs(c):
    ids = [w["id"] for w in c.watches]
    assert len(ids) == len(set(ids))
    assert all(C.SLUG_RE.match(i) for i in ids)


def test_rating_legend_covers_all_ratings(c):
    assert list(c.collection["rating_legend"]) == C.RATINGS


def test_no_links_to_old_wordpress_in_bodies(c):
    for slug, p in c.pages.items():
        assert "onlinewebshop.net" not in p.body, slug
        for link in p.meta.get("links") or []:
            assert "onlinewebshop.net" not in link["url"], slug


def test_every_article_has_known_section(c):
    known = {s["id"] for s in c.site["sections"]}
    for p in c.pages.values():
        if p.kind == "article":
            assert p.meta.get("section") in known, p.slug


def test_watch_pages_have_specs(c):
    for p in c.pages.values():
        if p.kind == "watch":
            assert p.meta["specs"].get("brand"), p.slug


def test_validator_catches_errors(c):
    """Validatoren skal faktisk fange fejl – ellers er den grønne test ingenting værd."""
    bad = C.Content(root=c.root, site=c.site, collection={
        "rating_legend": c.collection["rating_legend"],
        "watches": [
            {"id": "Bad Id", "brand": "X", "year": "1960", "caliber": "c", "type": "Steam", "rating": "A+",
             "image": "media/none.jpg", "page": "does-not-exist", "top75": ["Claude"]},
        ]}, pages={}, resources={})
    errs = "\n".join(C.validate(bad))
    for needle in ("slug", "ukendt rating", "ukendt type", "top75", "billedet findes ikke", "siden findes ikke"):
        assert needle in errs, needle


def test_media_referenced_or_explained(c):
    """Ingen forældreløse store filer: hver fil i media/ bruges af indholdet."""
    used = {w["image"] for w in c.watches}
    for p in c.pages.values():
        used.update(p.meta.get("images") or [])
        used.update(link["url"] for link in p.meta.get("links") or [] if link["url"].startswith("media/"))
        used.update("media/" + m for m in re.findall(r"\(\.\./\.\./media/([^)\s]+)", p.body))
    files = {str(f.relative_to(c.root)) for f in (c.root / "media").rglob("*") if f.is_file()}
    orphans = sorted(files - used)
    assert not orphans, f"ubrugte filer i media/: {orphans[:10]}"
