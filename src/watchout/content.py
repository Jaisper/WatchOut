"""Indlæsning og validering af indhold (content/ + media/).

Indholdet er sandheden: collection.yaml (samlingen), pages/*.md (ure og artikler),
resources.yaml (links) og site.yaml (forside, vidensektioner). Skemaet er beskrevet i
specs/001-wordpress-migration/data-model.md. `validate()` returnerer en liste af fejl;
tom liste = gyldigt indhold. Bruges af både build og tests.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]

RATINGS = ["+A", "A", "B", "C"]
TYPES = ["Automatic", "Manual", "Electric", "Tuning Fork", "Quartz", "Kinetic", "Eco-Drive",
         "Spring Drive", "Digital"]
TOP75 = ["Gemini", "OpenAI"]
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
    resources: dict
    errors: list[str] = field(default_factory=list)

    @property
    def watches(self) -> list[dict]:
        return self.collection.get("watches", [])

    def media_exists(self, rel: str) -> bool:
        return (self.root / rel).is_file()


def split_front_matter(text: str) -> tuple[dict, str]:
    if not text.startswith("---\n"):
        return {}, text
    _, fm, body = text.split("---\n", 2)
    return yaml.safe_load(fm) or {}, body.lstrip("\n")


def load(root: Path = ROOT) -> Content:
    c = root / "content"
    pages = {}
    for f in sorted((c / "pages").glob("*.md")):
        meta, body = split_front_matter(f.read_text(encoding="utf-8"))
        pages[f.stem] = Page(f.stem, meta, body)
    return Content(
        root=root,
        site=yaml.safe_load((c / "site.yaml").read_text(encoding="utf-8")) or {},
        collection=yaml.safe_load((c / "collection.yaml").read_text(encoding="utf-8")) or {},
        pages=pages,
        resources=yaml.safe_load((c / "resources.yaml").read_text(encoding="utf-8")) or {},
    )


def _req(errs: list[str], where: str, obj: dict, *keys: str) -> None:
    for k in keys:
        if obj.get(k) in (None, ""):
            errs.append(f"{where}: mangler '{k}'")


def validate(content: Content) -> list[str]:
    errs: list[str] = []
    sections = {s["id"] for s in content.site.get("sections", [])}
    if not sections:
        errs.append("site.yaml: mangler 'sections'")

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
        if not set(w.get("top75") or []) <= set(TOP75):
            errs.append(f"{where}: top75 må kun indeholde {TOP75}")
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
        elif p.meta.get("section") not in sections:
            errs.append(f"{where}: ukendt section {p.meta.get('section')!r}")
        for img in p.meta.get("images") or []:
            if not content.media_exists(img):
                errs.append(f"{where}: billedet findes ikke: {img}")
        for link in p.meta.get("links") or []:
            url = str(link.get("url", ""))
            if url.startswith("#/p/"):
                if url[4:] not in content.pages:
                    errs.append(f"{where}: link til manglende side {url}")
            elif url.startswith("media/"):
                if not content.media_exists(url):
                    errs.append(f"{where}: link til manglende fil {url}")
            elif not url.startswith(("http://", "https://")):
                errs.append(f"{where}: link skal være http(s), #/p/<slug> eller media/…: {link}")
            elif "onlinewebshop.net" in url:
                errs.append(f"{where}: link til det gamle WordPress-site: {url}")
        for target in MD_LINK_RE.findall(p.body):
            if target.startswith("../../media/"):
                if not content.media_exists(target[len("../../"):]):
                    errs.append(f"{where}: henviser til manglende fil {target}")
            elif target.endswith(".md") and "/" not in target:
                if target[:-3] not in content.pages:
                    errs.append(f"{where}: henviser til manglende side {target}")
            elif "onlinewebshop.net" in target:
                errs.append(f"{where}: link til det gamle WordPress-site: {target}")

    # --- ressourcer
    for g in content.resources.get("groups", []):
        _req(errs, f"resources.yaml {g.get('id')}", g, "id", "title")
        for it in g.get("items", []):
            if not str(it.get("url", "")).startswith(("http://", "https://")):
                errs.append(f"resources.yaml {g.get('id')}: ugyldig url {it}")
    return errs
