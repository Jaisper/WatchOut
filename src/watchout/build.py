"""Bygger det statiske site til _site/ (GitHub Pages).

Output:
  index.html, app.css, app.js       – frontend (fra site/, vanilla JS, ingen bundler)
  data/index.json                   – samling, sideoversigt, ressourcer, dokumenter, videoer, redirects, site-tekster
  data/pages/<slug>.json            – renderet HTML pr. side (hentes ved behov)
  media/...                         – originaler (≤1400 px) + thumbs/*.webp (480 px)
  404.html, robots.txt, sitemap.txt

Bygget er deterministisk: samme indhold giver samme output (testes).
"""
from __future__ import annotations

import hashlib
import html
import json
import re
import shutil
from pathlib import Path

import markdown
from PIL import Image, ImageOps

from . import content as C

THUMB = 480
SITE_URL = "https://jaisper.github.io/WatchOut/"
EMBED_HOSTS = ("jaisper.github.io",)

_STANDALONE_RE = re.compile(r'<p>\s*<a href="([^"]+)">([^<]+)</a>\s*</p>')
_YT_RE = re.compile(r"(?:youtube\.com/(?:embed/|watch\?v=)|youtu\.be/)([\w-]{6,})")


def thumb_rel(rel: str) -> str:
    """media/2019/05/x.jpg -> media/thumbs/2019/05/x.webp"""
    p = Path(rel)
    return str(Path("media/thumbs", *p.parts[1:]).with_suffix(".webp"))


def _sha1(p: Path) -> str:
    return hashlib.sha1(p.read_bytes()).hexdigest()


def make_thumb(src: Path, dest: Path, manifest: dict | None = None, key: str = "") -> None:
    """Laver en thumbnail. Med manifest (kilde → sha1) genbruges en cachet thumbnail, så længe originalen er uændret
    – også efter et frisk checkout i CI, hvor filernes mtime altid er ny (specs/011)."""
    if manifest is not None:
        digest = _sha1(src)
        if dest.exists() and manifest.get(key) == digest:
            return
        manifest[key] = digest
    elif dest.exists() and dest.stat().st_mtime >= src.stat().st_mtime:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    im = ImageOps.exif_transpose(Image.open(src))
    w, h = im.size
    s = min(w, h)  # kvadratisk beskæring omkring midten (urskiven)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
    im.thumbnail((THUMB, THUMB))
    im.convert("RGB").save(dest, "WEBP", quality=78, method=6)


def _host(url: str) -> str:
    m = re.match(r"https?://(?:www\.)?([^/]+)", url)
    return m.group(1) if m else url


def enhance(body_html: str) -> str:
    """Gør selvstændige links til rige blokke: YouTube (klik-for-at-afspille), PDF, egne embeds og linkkort."""

    def repl(m: re.Match) -> str:
        url, label = html.unescape(m.group(1)), html.unescape(m.group(2)).strip()
        e = html.escape
        yt = _YT_RE.search(url)
        if yt:
            vid = yt.group(1)
            return (f'<figure class="embed yt" data-yt="{e(vid)}"><button type="button" class="yt-play" '
                    f'aria-label="Play video: {e(label)}" style="background-image:url(https://i.ytimg.com/vi/{e(vid)}/hqdefault.jpg)">'
                    f'<span class="yt-icon" aria-hidden="true"></span></button>'
                    f'<figcaption><a href="https://www.youtube.com/watch?v={e(vid)}" target="_blank" rel="noopener">{e(label)} ↗</a></figcaption></figure>')
        if url.lower().endswith(".pdf"):
            name = label.removesuffix(".pdf").replace("_", " ").replace("-", " ")
            return (f'<div class="doc"><span class="doc-ic" aria-hidden="true">PDF</span><div class="doc-t"><strong>{e(name)}</strong>'
                    f'<span class="muted small">{e(_host(url)) if url.startswith("http") else "PDF document"}</span></div>'
                    f'<a class="btn btn-sm" href="{e(url)}" target="_blank" rel="noopener">Open</a>'
                    f'<button type="button" class="btn btn-sm btn-ghost" data-pdf="{e(url)}">Preview</button></div>')
        if url.startswith("http") and _host(url) in EMBED_HOSTS:
            return (f'<figure class="embed frame"><iframe src="{e(url)}" title="{e(label)}" loading="lazy" allowfullscreen></iframe>'
                    f'<figcaption><a href="{e(url)}" target="_blank" rel="noopener">Open “{e(label)}” in a new tab ↗</a></figcaption></figure>')
        if url.startswith("http"):
            return (f'<a class="linkcard" href="{e(url)}" target="_blank" rel="noopener"><span class="lc-t">{e(label)}</span>'
                    f'<span class="lc-h">{e(_host(url))} ↗</span></a>')
        return m.group(0)

    return _STANDALONE_RE.sub(repl, body_html)


_UNSAFE_TAG_RE = re.compile(r"<(script|style|iframe|object|embed|form)\b[\s\S]*?(?:</\1\s*>|$)", re.I)
_UNSAFE_ATTR_RE = re.compile(r"\s(?:on\w+|srcdoc)\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.I)


def sanitize(body_html: str) -> str:
    """Fjern aktivt indhold fra rå HTML i Markdown (fx indtastet via Add a watch, specs/004)."""
    out = _UNSAFE_TAG_RE.sub("", body_html)
    out = re.sub(r"<(script|style|iframe|object|embed|form)\b[^>]*>", "", out, flags=re.I)
    out = _UNSAFE_ATTR_RE.sub("", out)
    return re.sub(r'(href|src)\s*=\s*(["\'])\s*javascript:[^"\']*\2', r'\1=\2#\2', out, flags=re.I)


def render_body(md_text: str) -> str:
    out = sanitize(markdown.markdown(md_text, extensions=["tables", "sane_lists"], output_format="html"))
    out = out.replace('href="../../#/"', 'href="#/"')
    out = re.sub(r'(href|src)="\.\./\.\./(media/[^"]+)"', r'\1="\2"', out)
    out = re.sub(r'href="([a-z0-9-]+)\.md"', r'href="#/p/\1"', out)
    out = re.sub(r'<a href="(https?://[^"]+)"', r'<a href="\1" target="_blank" rel="noopener"', out)
    out = re.sub(r"<img ", '<img loading="lazy" ', out)
    out = re.sub(r"<table>", '<div class="tablewrap"><table>', out).replace("</table>", "</table></div>")
    return enhance(out)


def excerpt(md_text: str, n: int = 220) -> str:
    t = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", md_text)
    t = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"[#*_>`|-]+", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t if len(t) <= n else t[: n - 1].rsplit(" ", 1)[0] + "…"


_MD_STANDALONE_RE = re.compile(r"^\[([^\]]+)\]\((\S+?)\)$")


def guide_info(md_text: str) -> dict:
    """Ærligt resumé af en guide (specs/006): første rigtige prosa-afsnit (ellers intet) + hvad den indeholder.

    De importerede guides er ofte lister af links og videoer med en kort kommentar imellem – et blindt
    excerpt giver rod. Derfor: kun afsnit med mindst 80 tegn prosa tæller som resumé; resten beskrives
    som indhold (videoer, links, billeder) og en liste af de ting, guiden dækker."""
    blocks = [b.strip() for b in re.split(r"\n\s*\n", md_text) if b.strip()]
    summary = None
    for blk in blocks:
        if blk[0] in "#-!|[*>" or _MD_STANDALONE_RE.match(blk):
            continue
        t = _plain(blk)
        if len(t) >= 80:
            summary = t if len(t) <= 240 else t[:239].rsplit(" ", 1)[0] + "…"
            break
    covers, videos, links, seen = [], 0, 0, set()
    for label, url in re.findall(r"(?<!!)\[([^\]]+)\]\((\S+?)\)", md_text):
        if url.startswith("#") or url in seen:
            continue
        seen.add(url)
        if _YT_RE.search(url):
            videos += 1
        else:
            links += 1
        label = _plain(label).split(" | ")[0].strip(" *_")
        if label and label.lower() not in [c.lower() for c in covers]:
            covers.append(label)
    images = len(re.findall(r"!\[[^\]]*\]\(", md_text))
    return {"summary": summary, "covers": covers[:8], "counts": {"videos": videos, "links": links, "images": images}}


def _plain(md_text: str) -> str:
    t = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", md_text)
    return re.sub(r"\s+", " ", re.sub(r"[*_`]+", "", t)).strip()


def extract_videos(c: C.Content) -> list[dict]:
    """Alle YouTube-videoer i siderne. Billedtekst = samlerens afsnit lige før linket (hvis det er tekst)."""
    videos: dict[str, dict] = {}
    for slug, p in c.pages.items():
        blocks = [b.strip() for b in re.split(r"\n\s*\n", p.body) if b.strip()]
        for i, b in enumerate(blocks):
            m = _MD_STANDALONE_RE.match(b)
            yt = m and _YT_RE.search(m.group(2))
            if not yt:
                continue
            prev = blocks[i - 1] if i else ""
            caption = _plain(prev) if prev and not prev.startswith(("#", "-", "!", "|", "[", "*")) else ""
            v = videos.setdefault(yt.group(1), {"id": yt.group(1), "title": _plain(m.group(1).replace("\\", "")),
                                                "caption": caption, "pages": []})
            if not v["caption"] and caption:
                v["caption"] = caption
            if slug not in [x["slug"] for x in v["pages"]]:
                v["pages"].append({"slug": slug, "title": p.title, "kind": p.kind})
        for link in p.meta.get("links") or []:  # videoer i sidens linkliste
            yt = _YT_RE.search(str(link.get("url", "")))
            if yt and yt.group(1) not in videos:
                videos[yt.group(1)] = {"id": yt.group(1), "title": link.get("label") or p.title, "caption": "",
                                       "pages": [{"slug": slug, "title": p.title, "kind": p.kind}]}
    out = list(videos.values())
    for v in out:
        if v["title"].lower() in ("youtube video", "video", "youtube"):
            v["title"] = v["pages"][0]["title"]
    return sorted(out, key=lambda v: (v["pages"][0]["kind"] != "article", v["pages"][0]["title"].lower(), v["id"]))


def build_documents(c: C.Content) -> list[dict]:
    """Dokumenter med filstørrelse og de sider, der linker til filen."""
    out = []
    for d in c.documents.get("documents", []):
        f = d["file"]
        refs = (f, f"#/library/doc/{d['id']}")
        used = sorted({s for s, p in c.pages.items()
                       if f in p.body or any(l.get("url") in refs for l in p.meta.get("links") or [])}
                      | ({d["page"]} if d.get("page") else set()))
        out.append({**d, "note_html": render_note(d.get("note", "")), "size": (c.root / f).stat().st_size,
                    "pages": [{"slug": s, "title": c.pages[s].title, "kind": c.pages[s].kind} for s in used]})
    return out


def render_note(md_text: str) -> str:
    if not md_text:
        return ""
    out = markdown.markdown(md_text, output_format="html")
    return re.sub(r'<a href="(https?://[^"]+)"', r'<a href="\1" target="_blank" rel="noopener"', out)


def shared_media(c: C.Content) -> list[str]:
    """Mediefiler, der bruges af mere end ét ur/side/dokument. Editoren (specs/005) sletter aldrig disse,
    når et billede fjernes fra et ur. Et ur i samlingen og dets side tæller som én ejer."""
    owners: dict[str, set[str]] = {}

    def add(path: str, owner: str) -> None:
        owners.setdefault(path, set()).add(owner)

    for slug, p in c.pages.items():
        for m in p.meta.get("images") or []:
            add(m, slug)
        for link in p.meta.get("links") or []:
            if str(link.get("url", "")).startswith("media/"):
                add(link["url"], slug)
        for m in re.findall(r"\(\.\./\.\./(media/[^)\s]+)", p.body):
            add(m, slug)
    for w in c.watches:
        if w.get("image"):
            add(w["image"], w.get("page") or f"w:{w['id']}")
    for d in c.documents.get("documents", []):
        add(d["file"], f"doc:{d['id']}")
    return sorted(m for m, o in owners.items() if len(o) > 1)


def build_library(c: C.Content) -> list[dict]:
    """Library-emner (specs/006) med guides beriget og emnets videoer = egne + dem i dets guides."""
    vids = {v["id"]: v for v in extract_videos(c)}
    out = []
    for t in c.topics:
        guides = []
        videos = [v for v in (t.get("videos") or [])]
        for g in t.get("guides") or []:
            p = c.pages[g]
            guides.append({"slug": g, "title": p.title, **guide_info(p.body)})
            for v in vids.values():
                if v["id"] not in videos and any(x["slug"] == g for x in v["pages"]):
                    videos.append(v["id"])
        out.append({**{k: v for k, v in t.items() if k not in ("guides", "videos")},
                    "guides": guides, "videos": [v for v in videos if v in vids]})
    return out


def build_index(c: C.Content) -> dict:
    by_page = {w["page"]: w["id"] for w in c.watches if w.get("page")}
    pages = []
    for slug, p in c.pages.items():
        imgs = p.meta.get("images") or []
        pages.append({
            "slug": slug,
            "title": p.title,
            "kind": p.kind,
            "specs": p.meta.get("specs") or {},
            "image": imgs[0] if imgs else None,
            "thumb": thumb_rel(imgs[0]) if imgs else None,
            "watch": by_page.get(slug),  # id i samlingen, hvis uret stadig er i samlingen
            "excerpt": excerpt(p.body),
            "modified": (p.meta.get("source") or {}).get("modified"),
        })
    pages.sort(key=lambda x: x["title"].lower())
    claude = {e["id"]: {k: v for k, v in e.items() if k != "id"} for e in c.claude.get("watches", [])}
    watches = []
    for w in c.watches:
        page = c.pages.get(w.get("page") or "")
        imgs = list((page.meta.get("images") if page else None) or [])
        if w.get("image") and w["image"] not in imgs:
            imgs.insert(0, w["image"])
        cr = claude.get(w["id"])
        watches.append({**w, "claude": cr, "thumb": thumb_rel(w["image"]) if w.get("image") else None,
                        "images": imgs, "specs": (page.meta.get("specs") if page else None) or {},
                        "links": (page.meta.get("links") if page else None) or []})
    return {
        "site": c.site,
        "rating_legend": c.collection.get("rating_legend", {}),
        "claude_method": c.claude.get("method", {}),
        "ratings": C.RATINGS,
        "types": C.TYPES,
        "watches": watches,
        "pages": pages,
        "library": build_library(c),
        "documents": build_documents(c),
        "doc_categories": c.documents.get("categories", []),
        "videos": extract_videos(c),
        "redirects": c.redirects,
        "shared_media": shared_media(c),
        "hunt": c.hunt,  # DBA-jagtens seneste resultat (specs/009) eller None
    }


def build(out: Path, root: Path = C.ROOT) -> dict:
    c = C.load(root)
    errs = C.validate(c)
    if errs:
        raise SystemExit("Indholdet er ugyldigt:\n  " + "\n  ".join(errs))

    out.mkdir(parents=True, exist_ok=True)
    for f in ("app.css", "app.js", "add.js", "hunt.js", "favicon.svg", "apple-touch-icon.png",
              "manifest.webmanifest", "sw.js", "icon-192.png", "icon-512.png", "icon-maskable-512.png"):
        shutil.copy2(root / "site" / f, out / f)
    (out / ".nojekyll").write_text("")

    # medier: kopiér + thumbnails
    media_out = out / "media"
    for src in sorted((root / "media").rglob("*")):
        if src.is_file():
            dest = media_out / src.relative_to(root / "media")
            if not dest.exists() or dest.stat().st_size != src.stat().st_size:
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dest)
    index = build_index(c)
    needed = {w["image"] for w in c.watches if w.get("image")} | {p["image"] for p in index["pages"] if p["image"]}
    for w in index["watches"]:
        needed.update(w["images"])
    mf_path = out / "media" / "thumbs" / ".manifest.json"
    manifest = json.loads(mf_path.read_text()) if mf_path.exists() else {}
    for rel in sorted(needed):
        if rel.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
            make_thumb(root / rel, out / thumb_rel(rel), manifest, rel)
    mf_path.parent.mkdir(parents=True, exist_ok=True)
    mf_path.write_text(json.dumps(manifest, sort_keys=True))

    data = out / "data"
    (data / "pages").mkdir(parents=True, exist_ok=True)
    (data / "index.json").write_text(json.dumps(index, ensure_ascii=False, sort_keys=True), encoding="utf-8")
    for slug, p in c.pages.items():
        # md = rå Markdown, så editoren (specs/005) kan redigere teksten uden at gætte den ud fra HTML
        payload = {"slug": slug, "meta": p.meta, "html": render_body(p.body), "md": p.body}
        (data / "pages" / f"{slug}.json").write_text(json.dumps(payload, ensure_ascii=False, sort_keys=True), encoding="utf-8")

    # Cache-busting: GitHub Pages lader browsere cache i 10 min. Alle filer, index.html henter,
    # får byggets version (hash af indholdet), så nyt app.js aldrig mødes med gammelt index.json.
    h = hashlib.sha256()
    for f in [out / "app.js", out / "add.js", out / "hunt.js", out / "app.css", data / "index.json", *sorted((data / "pages").glob("*.json"))]:
        h.update(f.read_bytes())
    version = h.hexdigest()[:12]
    page = (root / "site" / "index.html").read_text(encoding="utf-8")
    page = page.replace('href="app.css"', f'href="app.css?v={version}"').replace('src="app.js"', f'src="app.js?v={version}"')
    page = page.replace('<meta charset="utf-8">', f'<meta charset="utf-8">\n  <meta name="build" content="{version}">')
    (out / "index.html").write_text(page, encoding="utf-8")
    (out / "404.html").write_text(page, encoding="utf-8")

    urls = [SITE_URL] + [f"{SITE_URL}#/w/{w['id']}" for w in c.watches] + [f"{SITE_URL}#/p/{s}" for s in c.pages] \
        + [f"{SITE_URL}#/library"] + [f"{SITE_URL}#/library/{t}" for t in sorted(c.topic_ids)]
    (out / "sitemap.txt").write_text("\n".join(urls) + "\n")
    (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}sitemap.txt\n")
    return {"watches": len(c.watches), "pages": len(c.pages), "thumbs": len(needed)}
