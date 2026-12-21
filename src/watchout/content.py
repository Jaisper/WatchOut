"""Indlæsning og validering af indhold (content/ + media/).

Indholdet er sandheden: collection.yaml (samlingen), pages/*.md (ure og artikler),
library.yaml (Library: emner med guides, dokumenter, videoer, links, tips og projekter),
documents.yaml (PDF'er), redirects.yaml (gamle slugs) og site.yaml (forside). Desuden hunt/results.json:
DBA-jagtens seneste resultat (specs/009) – genereret data, ikke samlerens indhold. Skemaet er beskrevet i
specs/001-wordpress-migration/data-model.md. `validate()` returnerer en liste af fejl;
tom liste = gyldigt indhold. Bruges af både build og tests.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]

RATINGS = ["+A", "A", "B", "C"]
TYPES = ["Automatic", "Manual", "Electric", "Tuning Fork", "Quartz", "Kinetic", "Eco-Drive",
         "Spring Drive", "Digital"]
CLAUDE_AXES = ("history", "rarity", "quality")
KINDS = {"watch", "article"}
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MD_LINK_RE = re.compile(r"\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")


@dataclass
class Page:
    slug: str
    meta: dict
    body: str

    @property
    def title(self) -> str:
        return self.meta.get("title", self.slug)

    @property
    def kind(self) -> str:
        return self.meta.get("kind", "article")


@dataclass
class Content:
    root: Path
    site: dict
    collection: dict
    pages: dict[str, Page]
    library: dict = field(default_factory=dict)
    claude: dict = field(default_factory=dict)
    documents: dict = field(default_factory=dict)
    redirects: dict = field(default_factory=dict)
    hunt: dict | None = None  # hunt/results.json (specs/009)
    errors: list[str] = field(default_factory=list)

    @property
    def watches(self) -> list[dict]:
        return self.collection.get("watches", [])

    @property
    def topics(self) -> list[dict]:
        return self.library.get("topics", [])

    @property
    def topic_ids(self) -> set[str]:
        return {t.get("id") for t in self.topics}

    @property
    def document_ids(self) -> set[str]:
        return {d.get("id") for d in self.documents.get("documents", [])}

    def media_exists(self, rel: str) -> bool:
        return (self.root / rel).is_file()


def split_front_matter(text: str) -> tuple[dict, str]:
    if not text.startswith("---\n"):
        return {}, text
    _, fm, body = text.split("---\n", 2)
    return yaml.safe_load(fm) or {}, body.lstrip("\n")


def _yaml(path: Path) -> dict:
    return (yaml.safe_load(path.read_text(encoding="utf-8")) or {}) if path.is_file() else {}


def load(root: Path = ROOT) -> Content:
    c = root / "content"
    pages = {}
    for f in sorted((c / "pages").glob("*.md")):
        meta, body = split_front_matter(f.read_text(encoding="utf-8"))
        pages[f.stem] = Page(f.stem, meta, body)
    return Content(
        root=root,
        site=_yaml(c / "site.yaml"),
        collection=_yaml(c / "collection.yaml"),
        pages=pages,
        library=_yaml(c / "library.yaml"),
        claude=_yaml(c / "claude-rating.yaml") if (c / "claude-rating.yaml").exists() else {},
        documents=_yaml(c / "documents.yaml"),
        redirects=_yaml(c / "redirects.yaml"),
        hunt=_json(root / "hunt" / "results.json"),
    )


def _json(path: Path) -> dict | None:
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None


LIBRARY_ICONS = {"hourglass", "gear", "hash", "wrench", "tag", "book"}


def resolve_target(content: Content, target: str) -> str | None:
    """Fejltekst hvis et internt mål ('#/p/..', '#/library/..') ikke findes, ellers None."""
    if target.startswith("#/p/"):
        slug = target[4:]
        if slug in content.pages:
            return None
        if slug in content.redirects:
            return resolve_target(content, content.redirects[slug]) if content.redirects[slug] != target else "løkke"
        return f"manglende side {target}"
    if target in ("#/", "#/archive", "#/library"):  # samlingen/arkivet – mål for slettede ure (specs/012)
        return None
    if target.startswith("#/library/"):
        parts = target[len("#/library/"):].split("/")
        if parts[0] == "doc" and len(parts) == 2:
            return None if parts[1] in content.document_ids else f"manglende dokument {target}"
        if len(parts) == 1 and parts[0] in content.topic_ids:
            return None
        return f"ukendt Library-emne {target}"
    return f"ukendt internt mål {target}"



def _req(errs: list[str], where: str, obj: dict, *keys: str) -> None:
    for k in keys:
        if obj.get(k) in (None, ""):
            errs.append(f"{where}: mangler '{k}'")


def validate(content: Content) -> list[str]:
    errs: list[str] = []

    # --- samlingen
    seen: set[str] = set()
    legend = content.collection.get("rating_legend", {})
    if set(legend) != set(RATINGS):
        errs.append(f"collection.yaml: rating_legend skal have præcis {RATINGS}")
    for i, w in enumerate(content.watches):
        where = f"collection.yaml[{i}] {w.get('id', '?')}"
        _req(errs, where, w, "id", "brand", "year", "caliber", "type", "rating", "image")
        wid = w.get("id", "")
        if not SLUG_RE.match(wid or ""):
            errs.append(f"{where}: id skal være et slug (a-z, 0-9, -)")
        if wid in seen:
            errs.append(f"{where}: dublet-id")
        seen.add(wid)
        if w.get("rating") not in RATINGS:
            errs.append(f"{where}: ukendt rating {w.get('rating')!r} (tilladt: {RATINGS})")
        if w.get("type") not in TYPES:
            errs.append(f"{where}: ukendt type {w.get('type')!r} (tilladt: {TYPES})")
        if "top75" in w:
            errs.append(f"{where}: top75 udgik i specs/007 – Claudes rating står i claude-rating.yaml")
        ys = w.get("year_sort")
        if ys is not None and not (1850 <= int(ys) <= 2100):
            errs.append(f"{where}: year_sort uden for interval")
        if w.get("image") and not content.media_exists(w["image"]):
            errs.append(f"{where}: billedet findes ikke: {w['image']}")
        if w.get("page") and w["page"] not in content.pages:
            errs.append(f"{where}: siden findes ikke: {w['page']}")
        if w.get("page") and content.pages.get(w["page"]) and content.pages[w["page"]].kind != "watch":
            errs.append(f"{where}: siden {w['page']} er ikke en ur-side")

    # --- sider
    for slug, p in content.pages.items():
        where = f"pages/{slug}.md"
        if not SLUG_RE.match(slug):
            errs.append(f"{where}: filnavnet skal være et slug")
        _req(errs, where, p.meta, "title", "kind")
        if p.kind not in KINDS:
            errs.append(f"{where}: ukendt kind {p.kind!r}")
        if p.kind == "watch":
            if not (p.meta.get("specs") or {}).get("brand"):
                errs.append(f"{where}: ur-side mangler specs.brand")
        elif "section" in p.meta:
            errs.append(f"{where}: 'section' udgår (specs/003) – artikler grupperes i Library")
        for img in p.meta.get("images") or []:
            if not content.media_exists(img):
                errs.append(f"{where}: billedet findes ikke: {img}")
        for link in p.meta.get("links") or []:
            url = str(link.get("url", ""))
            if url.startswith("#/"):
                if (e := resolve_target(content, url)):
                    errs.append(f"{where}: link til {e}")
            elif url.startswith("media/"):
                if not content.media_exists(url):
                    errs.append(f"{where}: link til manglende fil {url}")
            elif not url.startswith(("http://", "https://")):
                errs.append(f"{where}: link skal være http(s), #/p/<slug>, #/library/… eller media/…: {link}")
            elif "onlinewebshop.net" in url:
                errs.append(f"{where}: link til det gamle WordPress-site: {url}")
        for target in MD_LINK_RE.findall(p.body):
            if target.startswith("../../media/"):
                if not content.media_exists(target[len("../../"):]):
                    errs.append(f"{where}: henviser til manglende fil {target}")
            elif target.endswith(".md") and "/" not in target:
                if (e := resolve_target(content, f"#/p/{target[:-3]}")):
                    errs.append(f"{where}: henviser til {e}")
            elif "onlinewebshop.net" in target:
                errs.append(f"{where}: link til det gamle WordPress-site: {target}")

    # --- site
    if not re.match(r"^[\w.-]+/[\w.-]+$", str(content.site.get("repo", ""))):
        errs.append("site.yaml: 'repo' skal være <ejer>/<repo> (bruges af Add a watch, specs/004)")

    # --- dokumenter
    cats = {c.get("id") for c in content.documents.get("categories", [])}
    seen_docs: set[str] = set()
    for i, d in enumerate(content.documents.get("documents", [])):
        where = f"documents.yaml[{i}] {d.get('id', '?')}"
        _req(errs, where, d, "id", "title", "file", "category")
        if not SLUG_RE.match(d.get("id") or ""):
            errs.append(f"{where}: id skal være et slug")
        if d.get("id") in seen_docs:
            errs.append(f"{where}: dublet-id")
        seen_docs.add(d.get("id"))
        if d.get("category") not in cats:
            errs.append(f"{where}: ukendt category {d.get('category')!r}")
        f = str(d.get("file", ""))
        if not (f.startswith("media/") and f.lower().endswith(".pdf") and content.media_exists(f)):
            errs.append(f"{where}: filen findes ikke eller er ikke en PDF i media/: {f}")
        if d.get("page") and d["page"] not in content.pages:
            errs.append(f"{where}: siden findes ikke: {d['page']}")

    # --- redirects
    for old, target in content.redirects.items():
        if old in content.pages:
            errs.append(f"redirects.yaml {old}: siden findes stadig – slet siden eller redirecten")
        elif (e := resolve_target(content, str(target))):
            errs.append(f"redirects.yaml {old}: peger på {e}")

    # --- Claudes rating (specs/007). Ukendte id'er tillades: et ur kan være flyttet til arkivet.
    ranks: set = set()
    for i, e in enumerate(content.claude.get("watches", [])):
        where = f"claude-rating.yaml[{i}] {e.get('id', '?')}"
        _req(errs, where, e, "id", "rank", "score", *CLAUDE_AXES)
        if e.get("rank") in ranks:
            errs.append(f"{where}: rank {e.get('rank')} er brugt to gange")
        ranks.add(e.get("rank"))
        if not all(isinstance(e.get(k), int) and 0 <= e[k] <= 10 for k in CLAUDE_AXES):
            errs.append(f"{where}: history/rarity/quality skal være heltal 0–10")
        elif abs((e["history"] * 3.5 + e["rarity"] * 2.5 + e["quality"] * 2) / 0.8 - float(e.get("score") or 0)) > 0.01:
            errs.append(f"{where}: score passer ikke med formlen")
        if e.get("review", "deep") not in REVIEWS:
            errs.append(f"{where}: review skal være {sorted(REVIEWS)}")
        if e.get("confidence", "high") not in CONFIDENCE:
            errs.append(f"{where}: confidence skal være {sorted(CONFIDENCE)}")

    # --- library (specs/006)
    seen_topics: set[str] = set()
    in_topic_docs: set[str] = set()
    in_topic_guides: set[str] = set()
    for i, t in enumerate(content.topics):
        where = f"library.yaml[{i}] {t.get('id', '?')}"
        _req(errs, where, t, "id", "title", "text")
        if not SLUG_RE.match(t.get("id") or "") or t.get("id") in ("doc",):
            errs.append(f"{where}: id skal være et slug (og ikke 'doc')")
        if t.get("id") in seen_topics:
            errs.append(f"{where}: dublet-id")
        seen_topics.add(t.get("id"))
        icon = str(t.get("icon", ""))
        if icon and icon not in LIBRARY_ICONS and len(icon) > 3:
            errs.append(f"{where}: icon skal være {sorted(LIBRARY_ICONS)} eller højst 3 tegn")
        for g in t.get("guides") or []:
            p = content.pages.get(g)
            if not p or p.kind != "article":
                errs.append(f"{where}: guide findes ikke eller er ikke en artikel: {g}")
            in_topic_guides.add(g)
        for d in t.get("documents") or []:
            if d not in content.document_ids:
                errs.append(f"{where}: ukendt dokument {d}")
            in_topic_docs.add(d)
        for v in t.get("videos") or []:
            if not re.match(r"^[\w-]{6,}$", str(v)):
                errs.append(f"{where}: ugyldigt YouTube-id {v!r}")
        for key in ("links", "interactive"):
            for it in t.get(key) or []:
                _req(errs, f"{where} {key}", it, "url")
                if not str(it.get("url", "")).startswith(("http://", "https://")):
                    errs.append(f"{where}: ugyldig url {it}")
                if not (it.get("name") or it.get("title")):
                    errs.append(f"{where} {key}: mangler navn: {it}")
        for tip in t.get("tips") or []:
            _req(errs, f"{where} tips", tip, "title", "text")
    for d in sorted(content.document_ids - in_topic_docs):
        errs.append(f"documents.yaml {d}: står ikke i noget Library-emne")
    for slug, p in content.pages.items():
        if p.kind == "article" and slug not in in_topic_guides:
            errs.append(f"pages/{slug}.md: artiklen står ikke i noget Library-emne")
    if sum(1 for t in content.topics if t.get("hunt")) > 1:
        errs.append("library.yaml: højst ét emne må have hunt: true")
    errs += validate_hunt(content.hunt)
    return errs


DBA_URL_RE = re.compile(r"^https://www\.dba\.dk/[\w/.\-?=&%]*$")
CONFIDENCE = {"high", "medium", "low"}
REVIEWS = {"deep", "individual", "auto"}  # auto = første vurdering af et nyt ur (specs/010)


def _int(v, lo: int = 0, hi: int | None = None) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and v >= lo and (hi is None or v <= hi)


def validate_hunt(h: dict | None) -> list[str]:
    """hunt/results.json (specs/009). Teksten kommer fra DBA-annoncer via agenten og er utroværdig:
    links skal pege på www.dba.dk, og scoren skal følge formlen fra claude-rating.yaml."""
    if h is None:
        return []
    errs: list[str] = []
    w = "hunt/results.json"
    if not isinstance(h, dict):
        return [f"{w}: skal være et objekt"]
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", str(h.get("date", ""))):
        errs.append(f"{w}: date skal være ÅÅÅÅ-MM-DD")
    th = h.get("threshold") or {}
    if not isinstance(th.get("score"), (int, float)) or not th.get("watch"):
        errs.append(f"{w}: threshold skal have score og watch")
    for k in ("searches", "seen", "opened"):
        if not _int(h.get(k)):
            errs.append(f"{w}: {k} skal være et heltal ≥ 0")
    if h.get("max_price") is not None and not _int(h["max_price"], 1):
        errs.append(f"{w}: max_price skal være null eller et positivt heltal")
    if h.get("report") and not re.match(r"^hunt/reports/[\w-]+\.md$", str(h["report"])):
        errs.append(f"{w}: report skal ligge i hunt/reports/")
    for key in ("candidates", "close"):
        if not isinstance(h.get(key, []), list):
            errs.append(f"{w}: {key} skal være en liste")
            continue
        for i, c in enumerate(h.get(key, [])):
            where = f"{w} {key}[{i}] {c.get('id', '?') if isinstance(c, dict) else '?'}"
            if not isinstance(c, dict):
                errs.append(f"{where}: skal være et objekt")
                continue
            _req(errs, where, c, "id", "title", "url")
            if not DBA_URL_RE.match(str(c.get("url", ""))):
                errs.append(f"{where}: url skal pege på https://www.dba.dk/")
            if c.get("price") is not None and not _int(c["price"]):
                errs.append(f"{where}: price skal være et heltal (kr.) eller null")
            if not isinstance(c.get("score"), (int, float)):
                errs.append(f"{where}: mangler score")
            if key == "close":
                continue
            if not all(_int(c.get(a), 0, 10) for a in ("h", "s", "k")):
                errs.append(f"{where}: h/s/k skal være heltal 0–10")
            elif abs((c["h"] * 3.5 + c["s"] * 2.5 + c["k"] * 2) / 0.8 - float(c.get("score") or 0)) > 0.01:
                errs.append(f"{where}: score passer ikke med formlen")
            if not _int(c.get("rank"), 1):
                errs.append(f"{where}: rank skal være et heltal ≥ 1")
            if c.get("confidence") not in CONFIDENCE:
                errs.append(f"{where}: confidence skal være {sorted(CONFIDENCE)}")
            if not isinstance(c.get("flags", []), list) or not all(isinstance(x, str) for x in c.get("flags", [])):
                errs.append(f"{where}: flags skal være en liste af tekster")
            m = c.get("market")
            if m is not None and not (isinstance(m, dict) and all(m.get(x) is None or _int(m[x]) for x in ("median", "low", "high", "n"))):
                errs.append(f"{where}: market skal have heltal median/low/high/n")
    return errs
