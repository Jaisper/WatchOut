"""Bygget site: struktur, links, sikkerhed og determinisme (specs/002)."""
import hashlib
import json
import re
from pathlib import Path

import pytest

from watchout import content as C
from watchout.build import build, enhance, render_body, sanitize, thumb_rel

ROOT = C.ROOT


@pytest.fixture(scope="module")
def site(tmp_path_factory):
    out = tmp_path_factory.mktemp("site")
    build(out)
    return out


def test_build_outputs(site):
    for f in ("index.html", "404.html", "app.js", "app.css", "data/index.json", "sitemap.txt", "robots.txt", ".nojekyll"):
        assert (site / f).exists(), f


def test_index_json_shape(site):
    d = json.loads((site / "data/index.json").read_text())
    assert {"site", "watches", "pages", "library", "ratings", "types", "rating_legend",
            "documents", "doc_categories", "videos", "redirects"} <= set(d)
    assert len(d["watches"]) == len(C.load().watches)
    assert all(w["claude"]["score"] > 0 for w in d["watches"] if w.get("claude")) and "history" in d["claude_method"]
    assert not any("top75" in w for w in d["watches"])
    for w in d["watches"]:
        assert (site / w["thumb"]).exists(), w["thumb"]
        for img in w["images"]:
            assert (site / img).exists(), img


def test_every_page_rendered(site):
    c = C.load()
    for slug in c.pages:
        p = json.loads((site / "data/pages" / f"{slug}.json").read_text())
        assert p["slug"] == slug


def test_internal_links_resolve(site):
    c = C.load()
    for f in (site / "data/pages").glob("*.json"):
        h = json.loads(f.read_text())["html"]
        for slug in re.findall(r'href="#/p/([^"]+)"', h):
            assert slug in c.pages or slug in c.redirects, (f.name, slug)
        for rel in re.findall(r'(?:src|href|data-pdf)="(media/[^"]+)"', h):
            assert (site / rel).exists(), (f.name, rel)
        assert "onlinewebshop.net" not in h, f.name


def test_no_scripts_in_rendered_content(site):
    for f in (site / "data/pages").glob("*.json"):
        h = json.loads(f.read_text())["html"].lower()
        assert "<script" not in h and "javascript:" not in h and " onload=" not in h, f.name


def test_external_links_open_safely(site):
    for f in (site / "data/pages").glob("*.json"):
        h = json.loads(f.read_text())["html"]
        for tag in re.findall(r'<a [^>]*href="https?://[^>]*>', h):
            assert 'rel="noopener"' in tag, (f.name, tag)


def test_build_is_deterministic(tmp_path):
    def digest(d: Path) -> str:
        hs = hashlib.sha256()
        for f in sorted((d / "data").rglob("*.json")):
            hs.update(f.read_bytes())
        return hs.hexdigest()

    a, b = tmp_path / "a", tmp_path / "b"
    build(a)
    build(b)
    assert digest(a) == digest(b)


def test_enhance_youtube_pdf_and_linkcards():
    h = enhance('<p><a href="https://www.youtube.com/watch?v=abcDEF123">Video</a></p>')
    assert 'data-yt="abcDEF123"' in h and "<iframe" not in h  # klik-for-at-afspille: ingen tracking før klik
    h = enhance('<p><a href="media/2018/10/Movement1.pdf">Movement1.pdf</a></p>')
    assert 'class="doc"' in h and 'href="media/2018/10/Movement1.pdf" target="_blank"' in h
    h = enhance('<p><a href="https://example.com/x">Example</a></p>')
    assert 'class="linkcard"' in h and "example.com" in h
    h = enhance('<p><a href="https://jaisper.github.io/seiko-tree/">Tree</a></p>')
    assert "<iframe" in h


def test_render_rewrites_relative_links():
    h = render_body("[A](omega.md) ![x](../../media/2019/01/a.jpg)")
    assert 'href="#/p/omega"' in h and 'src="media/2019/01/a.jpg"' in h


def test_thumb_path():
    assert thumb_rel("media/2019/05/x.JPG") == "media/thumbs/2019/05/x.webp"


def test_frontend_escapes_by_default():
    js = (ROOT / "site/app.js").read_text()
    assert "function html(strings" in js and "const esc" in js
    # innerHTML må kun sættes via set()/fmt(), som escaper alt der ikke eksplicit er raw()
    assert js.count(".innerHTML =") <= 2


def test_library_index(site):
    """specs/003: dokumenter har størrelse og bagudlinks; videoer udtrækkes med samlerens billedtekst."""
    d = json.loads((site / "data/index.json").read_text())
    docs = {x["id"]: x for x in d["documents"]}
    assert all(x["size"] > 0 and (site / x["file"]).exists() for x in docs.values())
    assert [p["slug"] for p in docs["eta-valjoux-7750"]["pages"]] == ["montblanc-meisterstuck"]
    vids = {v["id"]: v for v in d["videos"]}
    assert len(vids) >= 10
    assert vids["rL0_vOw6eCc"]["caption"].startswith("This golden old")
    assert vids["CPS7aNCAwAA"]["pages"][0]["slug"] == "tuning-fork-watch"
    assert "6wkS4Y1n4Iw" in vids  # video fra en sides linkliste
    assert d["redirects"]["other-links"] == "#/p/how-a-mechanical-watch-works"


def test_library_topics(site):
    """specs/006: Library er ordnet efter emne; guides har et ærligt resumé, emner får deres guides' videoer."""
    d = json.loads((site / "data/index.json").read_text())
    topics = {t["id"]: t for t in d["library"]}
    assert {"history", "how-it-works", "dating", "service", "seiko", "omega", "buying", "brands"} <= set(topics)
    hist = topics["history"]["guides"][0]
    assert hist["summary"] is None  # kun links og videoer – intet rod-uddrag
    assert hist["counts"]["videos"] == 3 and "Evolution of the Watch" in hist["covers"]
    assert topics["how-it-works"]["guides"][1]["summary"].startswith("The low frequency")
    assert "CPS7aNCAwAA" in topics["how-it-works"]["videos"]  # fra tuning-fork-guiden
    vids = {v["id"] for v in d["videos"]}
    assert all(v in vids for t in d["library"] for v in t["videos"])
    assert "#/library/seiko" in (site / "sitemap.txt").read_text()


def test_guide_info():
    from watchout.build import guide_info
    g = guide_info("Hi\n\n[A](https://youtu.be/abcdefg)\n\n- [B](https://b.example)\n- [B again](https://b.example)\n\n![](x.jpg)")
    assert g == {"summary": None, "covers": ["A", "B"], "counts": {"videos": 1, "links": 1, "images": 1}}


def test_assets_are_versioned(site):
    """index.html henter app.js/app.css med byggets version, så cachen ikke blander gammelt og nyt."""
    h = (site / "index.html").read_text()
    v = re.search(r'<meta name="build" content="([0-9a-f]{12})">', h).group(1)
    assert f'src="app.js?v={v}"' in h and f'href="app.css?v={v}"' in h
    assert (site / "404.html").read_text() == h


def test_sanitize_removes_active_content():
    """specs/004: fri tekst fra Add a watch kan ikke indsætte scripts – og stopper ikke buildet."""
    h = render_body('Hi <script>alert(1)</script> <img src="x.jpg" onerror="alert(2)"> [a](javascript:alert(3)) <iframe src="//x"></iframe>')
    low = h.lower()
    assert "<script" not in low and "onerror" not in low and "javascript:" not in low and "<iframe" not in low
    assert sanitize('<p class="x">ok</p>') == '<p class="x">ok</p>'


def test_editor_data(site):
    """specs/005: editoren får rå Markdown pr. side og en liste over delte medier (slettes aldrig)."""
    c = C.load()
    p = json.loads((site / "data/pages/serial-numbers.json").read_text())
    assert p["md"] == c.pages["serial-numbers"].body
    d = json.loads((site / "data/index.json").read_text())
    shared = set(d["shared_media"])
    assert "media/2022/10/Citizen.pdf" in shared  # både urside og dokument
    for w in d["watches"]:
        assert w["image"] not in shared or sum(w["image"] in (x.get("images") or []) for x in d["watches"]) > 1


def test_hunt_in_index(site):
    # specs/009: DBA-jagtens resultat ligger i index.json, og emnet med hunt: true findes
    d = json.loads((site / "data/index.json").read_text())
    assert isinstance(d["hunt"]["candidates"], list) and all(c["url"].startswith("https://www.dba.dk/") for c in d["hunt"]["candidates"])
    assert [t["id"] for t in d["library"] if t.get("hunt")] == ["buying"]
    assert (site / "hunt.js").exists()


def test_installable_app(site):
    """specs/013: manifest med id og ikoner, service worker og Apple-meta, så sitet kan gemmes som app."""
    m = json.loads((site / "manifest.webmanifest").read_text())
    assert m["id"] and m["display"] == "standalone"
    for ic in m["icons"]:
        assert (site / ic["src"]).exists(), ic["src"]
    assert (site / "sw.js").exists()
    page = (site / "index.html").read_text()
    assert 'rel="manifest"' in page and "apple-mobile-web-app-capable" in page
