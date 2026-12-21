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


def test_articles_have_no_section(c):
    """specs/003: artikler grupperes i Library – 'section' og site.sections er udgået."""
    assert "sections" not in c.site
    assert not [p.slug for p in c.pages.values() if "section" in p.meta]


def test_documents_are_complete(c):
    """Hver PDF i media/ er i Library, og hvert dokument har en kendt kategori."""
    docs = c.documents["documents"]
    files = {str(f.relative_to(c.root)) for f in (c.root / "media").rglob("*.pdf")}
    assert {d["file"] for d in docs} == files
    assert {d["category"] for d in docs} <= {k["id"] for k in c.documents["categories"]}


def test_redirects_cover_removed_pages(c):
    """Gamle slugs fra WordPress-migreringen må ikke give 404."""
    for old in ("the-amazing-accutron", "other-links", "omega-serial-numbers", "tissot-serial-numbers-3",
                "zenith-serial-numbers", "seiko-tree", "omega-movements-part-1", "eta-valjoux-7750-tech-manual"):
        assert old in c.redirects and old not in c.pages, old
        assert C.resolve_target(c, c.redirects[old]) is None, old


def test_validator_catches_library_errors(c):
    bad = C.Content(root=c.root, site=c.site, collection=c.collection, pages=c.pages,
                    library={"topics": [{"id": "Bad Topic", "title": "T", "text": "t", "icon": "spaceship",
                                         "guides": ["tuning-fork-watch", "montblanc-meisterstuck"], "documents": ["ghost"],
                                         "links": [{"name": "x", "url": "ftp://x"}]}]},
                    documents={"categories": [{"id": "books", "title": "Books"}], "documents": [
                        {"id": "x", "title": "X", "file": "media/none.pdf", "category": "comics", "page": "nope"}]},
                    redirects={"serial-numbers": "#/p/serial-numbers", "gone": "#/p/also-gone",
                               "bad-doc": "#/library/doc/none", "bad-tab": "#/library/shop"})
    errs = "\n".join(C.validate(bad))
    for needle in ("ukendt category", "filen findes ikke", "siden findes ikke: nope", "siden findes stadig",
                   "manglende side #/p/also-gone", "manglende dokument", "ukendt Library-emne", "id skal være et slug", "icon skal",
                   "er ikke en artikel: montblanc-meisterstuck", "ukendt dokument ghost", "ugyldig url",
                   "står ikke i noget Library-emne"):
        assert needle in errs, needle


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
             "image": "media/none.jpg", "page": "does-not-exist", "top75": ["Gemini"]},
        ]}, pages={})
    errs = "\n".join(C.validate(bad))
    for needle in ("slug", "ukendt rating", "ukendt type", "top75", "billedet findes ikke", "siden findes ikke", "top75 udgik"):
        assert needle in errs, needle


def test_media_referenced_or_explained(c):
    """Ingen forældreløse store filer: hver fil i media/ bruges af indholdet."""
    used = {w["image"] for w in c.watches}
    for p in c.pages.values():
        used.update(p.meta.get("images") or [])
        used.update(link["url"] for link in p.meta.get("links") or [] if link["url"].startswith("media/"))
        used.update("media/" + m for m in re.findall(r"\(\.\./\.\./media/([^)\s]+)", p.body))
    used.update(d["file"] for d in c.documents.get("documents", []))
    files = {str(f.relative_to(c.root)) for f in (c.root / "media").rglob("*") if f.is_file()}
    orphans = sorted(files - used)
    assert not orphans, f"ubrugte filer i media/: {orphans[:10]}"


def test_claude_rating(c):
    """specs/007: rangerne er entydige, og scoren følger formlen. Et nyt ur fra sitet må mangle rating, indtil Claude har vurderet det."""
    rated = {e["id"]: e for e in c.claude["watches"]}
    assert sorted(e["rank"] for e in rated.values()) == list(range(1, len(rated) + 1))
    assert rated["seiko-pogue"]["history"] == 9  # familiehistorik, ikke det fløjne ur (review 2026-12-20)
    assert rated["seiko-seikomatic-silverwave"]["history"] == 8  # Claudes egen justering af 2026-reviewet
    bad = C.Content(root=c.root, site=c.site, collection={"rating_legend": {}, "watches": []}, pages={},
                    claude={"watches": [{"id": "x", "rank": 1, "score": 50, "history": 9, "rarity": 11, "quality": 1},
                                        {"id": "y", "rank": 1, "score": 60, "history": 5, "rarity": 5, "quality": 5}]})
    errs = "\n".join(C.validate(bad))
    for needle in ("heltal 0–10", "brugt to gange", "passer ikke med formlen"):
        assert needle in errs, needle


def test_auto_rating_rerank(c):
    """specs/010: nye ure uden rang placeres efter score; ved lighed bevarer de eksisterende deres plads."""
    from watchout import rating as R
    entries = [{"id": "a", "rank": 1, "history": 5, "rarity": 5, "quality": 5},
               {"id": "b", "rank": 2, "history": 4, "rarity": 4, "quality": 4},
               {"id": "new", "history": 5, "rarity": 5, "quality": 5, "review": "auto"},
               {"id": "top", "history": 9, "rarity": 9, "quality": 9}]
    assert [e["id"] for e in R.rerank(entries)] == ["top", "a", "new", "b"]
    assert [e["rank"] for e in entries] == [1, 2, 3, 4] and entries[2]["score"] == 50
    assert R.unrated(c) == [] or all(isinstance(i, str) for i in R.unrated(c))
    bad = C.Content(root=c.root, site=c.site, collection={"rating_legend": {}, "watches": []}, pages={},
                    claude={"watches": [{"id": "x", "rank": 1, "score": 50, "history": 5, "rarity": 5, "quality": 5,
                                         "review": "guess", "confidence": "sure"}]})
    errs = "\n".join(C.validate(bad))
    assert "review skal være" in errs and "confidence skal være" in errs


def test_deleted_watch_redirect(c):
    """specs/012: en slettet urside må pege tilbage på samlingen eller arkivet."""
    assert C.resolve_target(c, "#/") is None and C.resolve_target(c, "#/archive") is None
    assert C.resolve_target(c, "#/nope") is not None
