"""Engangsmigrering fra WordPress (watchout.onlinewebshop.net) til indhold som data.

Se specs/001-wordpress-migration. Scriptet:
  1. henter sider og medier via WordPress REST API (cache i .cache/wp/),
  2. omdanner samlingstabellen (TablePress) til content/collection.yaml,
  3. omdanner hver side til content/pages/<slug>.md (YAML front matter + Markdown),
  4. omdanner linksider til content/resources.yaml,
  5. henter billeder og PDF'er til media/ (billeder nedskaleres til højst 1400 px).

Kør:  python scripts/import_wordpress.py            (henter fra live-sitet)
      python scripts/import_wordpress.py --offline  (bruger kun cachen)
Scriptet er idempotent; manuelle rettelser efter migreringen laves direkte i content/.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import html
import io
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import yaml
from bs4 import BeautifulSoup, NavigableString, Tag
from markdownify import markdownify
from PIL import Image, ImageOps

SITE = "https://watchout.onlinewebshop.net"
ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "wp"
CONTENT = ROOT / "content"
PAGES = CONTENT / "pages"
MEDIA = ROOT / "media"
MAX_EDGE = 1400

# Sider der ikke migreres (WordPress-skabeloner, tests, forældede kopier, erstattet af appens egne visninger).
SKIP = {
    "sample-page", "contact-us", "1-column", "2-column", "3-column", "template", "test", "formular",
    "old-the-collection", "watch-model-search", "new-collection", "watch-repair",
    "my-collection",  # -> content/collection.yaml
    "home",           # -> content/site.yaml
    "omega-movements-part-2", "omega-movements-part-3", "omega-movements-part-4",  # indeholdt i part 1
}
ALIASES = {
    "omega-movements-part-2": "omega-movements-part-1",
    "omega-movements-part-3": "omega-movements-part-1",
    "omega-movements-part-4": "omega-movements-part-1",
}
# Linksider -> content/resources.yaml (gruppe-id, titel)
RESOURCE_PAGES = {
    "watch-shopping": ("markets", "Watch markets & straps"),
    "market-places": ("markets", "Watch markets & straps"),
    "other-links-2": ("links", "Recommended sites"),
    "watch-brands": ("brands", "Brand directories"),
    "watch-wiki": ("brands", "Brand directories"),
}
SECTIONS = {
    "history": ["the-history-of-timekeeping-devices", "other-links", "origins-of-aut-watch",
                "inventing-the-electronic-watch", "tuning-fork-watch", "the-amazing-accutron",
                "how-a-tuning-fork-watch-work"],
    "seiko": ["seiko-tree", "story-of-seiko"],
    "omega": ["omega-movements-part-1", "omega-constellation", "last-pie-constellation"],
    "repair": ["eta-6498-1-tech-manual", "eta-valjoux-7750-tech-manual"],
    "serials": ["serial-numbers"],
}
# Sider hvis indhold WordPress ikke leverer via API'et (PDF-embed uden renderet indhold).
MANUAL_PDF = {"eta-valjoux-7750-tech-manual": "ETA_CT_7750_FDE_465595_14.pdf"}

SIZE_RE = re.compile(r"-(?:\d+x\d+|scaled)(?=\.\w+$)")


# ---------------------------------------------------------------- hent
def fetch(url: str, timeout: int = 90) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "watchout-migration/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def load_api(kind: str, offline: bool) -> list[dict]:
    out: list[dict] = []
    for page in range(1, 20):
        f = CACHE / f"{kind}_{page}.json"
        if not f.exists():
            if offline:
                break
            try:
                raw = fetch(f"{SITE}/wp-json/wp/v2/{kind}?per_page=100&page={page}").decode("utf-8")
            except urllib.error.HTTPError as e:  # 400 = ingen flere sider
                if e.code == 400:
                    break
                raise
            # Et plugin skriver fejlsøgningsoutput foran JSON'en; skær det væk.
            i = raw.find('[{"id"')
            raw = raw[i:] if i >= 0 else raw[raw.find("["):]
            CACHE.mkdir(parents=True, exist_ok=True)
            f.write_text(raw, encoding="utf-8")
        items = json.loads(f.read_text(encoding="utf-8"))
        if not items:
            break
        out.extend(items)
        if len(items) < 100:
            break
    return out


# ---------------------------------------------------------------- medier
class MediaLib:
    """Slår WordPress-URL'er op og planlægger download til media/YYYY/MM/<fil>."""

    def __init__(self, media: list[dict]):
        self.by_key: dict[str, dict] = {}
        for m in media:
            urls = [m["source_url"]]
            for s in ((m.get("media_details") or {}).get("sizes") or {}).values():
                urls.append(s.get("source_url", ""))
            for u in urls:
                k = self.key(u)
                if k:
                    self.by_key.setdefault(k, m)
                    self.by_key.setdefault(SIZE_RE.sub("", k), m)
        self.jobs: dict[str, list[str]] = {}  # lokal sti -> kandidat-URL'er

    @staticmethod
    def key(url: str) -> str | None:
        if not url or "/wp-content/uploads/" not in url:
            return None
        if "onlinewebshop.net" not in url and not url.startswith("/"):
            return None
        return urllib.parse.unquote(url.split("/wp-content/uploads/", 1)[1].split("?")[0])

    def local(self, url: str) -> str | None:
        """Returnerer repo-relativ sti (media/...) for en upload-URL, eller None hvis ekstern."""
        k = self.key(url)
        if not k:
            return None
        m = self.by_key.get(k) or self.by_key.get(SIZE_RE.sub("", k))
        if m:
            src = m["source_url"]
            name = self.key(src)
            # foretræk WordPress' "original_image" frem for "-scaled"-kopien
            orig = (m.get("media_details") or {}).get("original_image")
            if orig and name:
                name = name.rsplit("/", 1)[0] + "/" + orig
                src = src.rsplit("/", 1)[0] + "/" + orig
        else:
            name = SIZE_RE.sub("", k)
            src = f"{SITE}/wp-content/uploads/{name}"
        rel = "media/" + name
        cands = self.jobs.setdefault(rel, [])
        for u in (src, SIZE_RE.sub("", src), url):
            u = u.replace("http://", "https://")
            if u not in cands:
                cands.append(u)
        return rel

    def download_all(self, offline: bool) -> list[str]:
        missing: list[str] = []

        def one(item):
            rel, cands = item
            dest = ROOT / rel
            if dest.exists():
                return None
            if offline:
                return rel
            data = None
            for u in cands:
                try:
                    data = fetch(u)
                    break
                except Exception:
                    continue
            if data is None:
                return rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            if dest.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
                try:
                    im = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
                    im.thumbnail((MAX_EDGE, MAX_EDGE))
                    buf = io.BytesIO()
                    if dest.suffix.lower() == ".png" and im.mode in ("RGBA", "LA", "P"):
                        im.save(buf, "PNG", optimize=True)
                    else:
                        im.convert("RGB").save(buf, "JPEG", quality=80, optimize=True, progressive=True)
                    data = buf.getvalue()
                except Exception:
                    pass
            dest.write_bytes(data)
            return None

        with cf.ThreadPoolExecutor(8) as ex:
            for r in ex.map(one, sorted(self.jobs.items())):
                if r:
                    missing.append(r)
        return missing


# ---------------------------------------------------------------- tekst
def text(el) -> str:
    return re.sub(r"\s+", " ", html.unescape(el.get_text(" ") if isinstance(el, Tag) else str(el))).strip()


def lines(el: Tag) -> list[str]:
    parts = re.split(r"<br\s*/?>", el.decode_contents())
    out = [text(BeautifulSoup(p, "html.parser")) for p in parts]
    return [o for o in out if o]


def slug_from_url(url: str) -> str | None:
    p = urllib.parse.urlparse(url)
    if p.netloc and "onlinewebshop.net" not in p.netloc:
        return None
    segs = [s for s in p.path.split("/") if s]
    if not segs or segs[0] in {"wp-content", "wp-admin", "wp-json"}:
        return None
    return segs[-1]


def slugify(s: str) -> str:
    s = s.lower().translate(str.maketrans("æøåéèüöäß", "aoaeeuoas"))
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def parse_year(y: str) -> tuple[int | None, bool]:
    """'1960’s' -> (1960, True); '1973-77' -> (1973, False); '202x' -> (2020, True)."""
    y = y.replace("’", "'").strip()
    m = re.match(r"^(\d{3})x", y)
    if m:
        return int(m.group(1)) * 10, True
    m = re.match(r"^(\d{4})", y)
    if not m:
        return None, True
    approx = "'s" in y or y.endswith("s")
    v = int(m.group(1))
    return (v // 10 * 10 if approx else v), approx


# ---------------------------------------------------------------- samlingen
def parse_collection(page: dict, lib: MediaLib, kept: set[str]) -> list[dict]:
    soup = BeautifulSoup(page["content"]["rendered"], "html.parser")
    out, seen = [], set()
    for tr in soup.select("table.tablepress tbody tr"):
        tds = tr.find_all("td")
        if len(tds) < 7:
            continue
        a = tds[0].find("a")
        img = tds[0].find("img")
        brand = text(tds[1])
        ml = lines(tds[2])
        model, notes = (ml[0] if ml else ""), ml[1:]
        year = text(tds[3]).replace("’", "'")
        slug = slug_from_url(a["href"]) if a and a.get("href") else None
        slug = ALIASES.get(slug, slug)
        wid = slug if slug and slug not in seen else slugify(f"{brand}-{model}-{year}")
        while wid in seen:
            wid += "-2"
        seen.add(wid)
        y, approx = parse_year(year)
        entry = {
            "id": wid,
            "brand": brand,
            "model": model,
            "notes": notes,
            "year": year,
            "year_sort": y,
            "year_approx": approx,
            "caliber": text(tds[4]),
            "type": text(tds[5]),
            "rating": text(tds[6]),
            "top75": [n for n, td in (("Gemini", tds[7] if len(tds) > 7 else None),
                                      ("OpenAI", tds[8] if len(tds) > 8 else None)) if td and text(td).upper() == "X"],
            "image": lib.local(img["src"]) if img else None,
            "page": slug if slug in kept else None,
        }
        if not entry["notes"]:
            del entry["notes"]
        out.append(entry)
    return out


# ---------------------------------------------------------------- sider
def find_spec_table(soup) -> Tag | None:
    for t in soup.find_all("table"):
        first = t.find("td")
        if first and text(first).rstrip(":").lower() == "brand":
            return t
    return None


def youtube_id(url: str) -> str | None:
    m = re.search(r"(?:youtube\.com/(?:embed/|watch\?v=)|youtu\.be/)([\w-]{6,})", url)
    return m.group(1) if m else None


def standalone_link(soup, label: str, url: str) -> Tag:
    p = soup.new_tag("p")
    a = soup.new_tag("a", href=url)
    a.string = label
    p.append(a)
    return p


def convert_page(page: dict, lib: MediaLib, kept: set[str]) -> tuple[dict, str]:
    slug = page["slug"]
    soup = BeautifulSoup(page["content"]["rendered"], "html.parser")
    for t in soup.find_all(["script", "style", "canvas", "form", "noscript"]):
        t.decompose()

    meta: dict = {"title": html.unescape(page["title"]["rendered"]).strip()}

    # specifikationstabel -> front matter
    spec = find_spec_table(soup)
    if spec:
        specs, links = {}, []
        for tr in spec.find_all("tr"):
            tds = tr.find_all("td")
            if len(tds) < 2:
                continue
            k = text(tds[0]).rstrip(":").strip().lower()
            anchors = [a for a in tds[1].find_all("a") if a.get("href") and text(a)]
            if k in {"links", "link", "search", "more"}:
                for a in anchors:
                    links.append({"label": text(a), "url": a["href"], **({"kind": "search"} if k == "search" else {})})
            elif k:
                v = " · ".join(lines(tds[1]))
                if v:
                    specs[k] = v
                # et link i en specifikationsværdi (typisk kaliber) bevares som reference
                for a in anchors:
                    links.append({"label": text(a), "url": a["href"], "kind": "reference"})
        for link in links:
            loc = lib.local(link["url"])
            s = slug_from_url(link["url"]) if "onlinewebshop.net" in link["url"] else None
            if loc:
                link["url"] = loc
            elif s:
                s = ALIASES.get(s, s)
                link["url"] = f"#/p/{s}" if s in kept else "#/"
        meta["kind"] = "watch"
        meta["specs"] = specs
        if links:
            meta["links"] = links
        (spec.find_parent("figure") or spec).decompose()
    else:
        meta["kind"] = "article"
        for sec, slugs in SECTIONS.items():
            if slug in slugs:
                meta["section"] = sec
        if slug.endswith("serial-numbers") or "serial-numbers-" in slug:
            meta["section"] = "serials"
        meta.setdefault("section", "notes")

    # PDF-embeds -> selvstændige links
    for a in soup.select("a.pdfemb-viewer"):
        loc = lib.local(a["href"])
        rel = "../../" + loc if loc else a["href"]
        box = a.find_parent("div") or a
        box.replace_with(standalone_link(soup, f"{text(a)}.pdf" if not text(a).lower().endswith(".pdf") else text(a), rel))
    if slug in MANUAL_PDF:
        url = next((u for u in lib.by_key if u.endswith(MANUAL_PDF[slug])), None)
        rel = lib.local(f"{SITE}/wp-content/uploads/{url}") if url else None
        if rel:
            soup.append(standalone_link(soup, MANUAL_PDF[slug], "../../" + rel))

    # embeds -> selvstændige links (appen gør dem til afspillere/kort)
    for fig in soup.select("figure.wp-block-embed"):
        ifr = fig.find("iframe")
        url = ifr["src"] if ifr else text(fig.select_one(".wp-block-embed__wrapper") or fig)
        vid = youtube_id(url)
        label = (ifr.get("title") if ifr else None) or ("YouTube video" if vid else url)
        fig.replace_with(standalone_link(soup, label, f"https://www.youtube.com/watch?v={vid}" if vid else url))
    for ifr in soup.find_all("iframe"):
        url = ifr.get("src", "")
        vid = youtube_id(url)
        wrapper = ifr.find_parent("div") or ifr
        label = ifr.get("title") or ("YouTube video" if vid else urllib.parse.urlparse(url).netloc)
        wrapper.replace_with(standalone_link(soup, label, f"https://www.youtube.com/watch?v={vid}" if vid else url))

    # billeder
    gallery: list[str] = []
    for img in soup.find_all("img"):
        src = img.get("src", "")
        rel = lib.local(src)
        if rel and meta["kind"] == "watch":
            if rel not in gallery:
                gallery.append(rel)
            box = img.find_parent("figure") or img.find_parent("a") or img
            parent_block = box.find_parent("div", class_="wp-block-image")
            if box.name == "figure" and box.parent and box.parent.name == "figure":  # galleri-blok
                box = box.parent
            (parent_block or box).decompose() if (parent_block or box).parent else None
            continue
        if rel:
            img["src"] = "../../" + rel
        for attr in ("srcset", "sizes", "width", "height", "style", "class", "loading", "decoding"):
            img.attrs.pop(attr, None)
        a = img.find_parent("a")
        if a and lib.key(a.get("href", "")):
            a.unwrap()
    if gallery:
        meta["images"] = gallery

    # links: interne sider og uploads
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if href.startswith("../../"):
            continue
        local = lib.local(href)
        if local:
            a["href"] = "../../" + local
            continue
        s = slug_from_url(href)
        if s and "onlinewebshop.net" in href:
            s = ALIASES.get(s, s)
            a["href"] = f"{s}.md" if s in kept else "../../#/"
        for attr in ("rel", "target", "aria-label", "class", "style"):
            a.attrs.pop(attr, None)

    for p in soup.find_all(["p", "h1", "h2", "h3", "h4", "h5", "h6"]):
        if not text(p) and not p.find(["img", "a"]):
            p.decompose()
    for br in soup.select("h1 br, h2 br, h3 br, h4 br, h5 br, h6 br"):
        br.decompose()

    body = markdownify(str(soup), heading_style="ATX", bullets="-", strip=["span", "div", "figure", "figcaption"])
    body = body.replace(" ", " ")
    body = re.sub(r"[ \t]+\n", "\n", body)
    body = re.sub(r"\n{3,}", "\n\n", body).strip() + "\n"

    meta["source"] = {"wordpress_id": page["id"], "url": page["link"], "modified": page["modified"][:10]}
    return meta, body


def parse_resources(pages: dict[str, dict]) -> list[dict]:
    groups: dict[str, dict] = {}
    for slug, (gid, title) in RESOURCE_PAGES.items():
        p = pages.get(slug)
        if not p:
            continue
        g = groups.setdefault(gid, {"id": gid, "title": title, "items": []})
        soup = BeautifulSoup(p["content"]["rendered"], "html.parser")
        known = {i["url"].rstrip("/") for i in g["items"]}
        for tr in soup.find_all("tr"):
            tds = tr.find_all("td")
            anchors = [a for a in tr.find_all("a", href=True)]
            if len(tds) == 2 and anchors:
                a = anchors[0]
                url = a["href"]
                if url.rstrip("/") in known:
                    continue
                known.add(url.rstrip("/"))
                name = text(a)
                if name.startswith("http"):
                    name = urllib.parse.urlparse(url).netloc.removeprefix("www.")
                g["items"].append({"name": name, "url": url, "note": text(tds[1]).strip(" '‘")})
            elif len(tds) == 1:
                for a in anchors:
                    if a["href"].rstrip("/") not in known:
                        known.add(a["href"].rstrip("/"))
                        g["items"].append({"name": text(a), "url": a["href"]})
        for ifr in soup.find_all("iframe"):
            url = ifr["src"]
            if url.rstrip("/") not in known:
                known.add(url.rstrip("/"))
                host = urllib.parse.urlparse(url).netloc.removeprefix("www.")
                g["items"].append({"name": host, "url": url})
    return list(groups.values())


def parse_home(page: dict) -> dict:
    soup = BeautifulSoup(page["content"]["rendered"], "html.parser")
    paras = [text(p) for p in soup.find_all("p") if text(p)]
    steps = [text(li) for li in soup.select("ol li")]
    return {
        "intro": paras[0] if paras else "",
        "tips": [{"title": "Always be cautious when setting day/date/time",
                  "text": paras[2] if len(paras) > 2 else "",
                  "steps": steps}],
    }


def scrub_missing(missing: set[str]) -> None:
    """Fjerner referencer til filer, der også mangler (404) på det gamle site."""
    for f in PAGES.glob("*.md"):
        s = f.read_text(encoding="utf-8")
        _, fm, body = s.split("---\n", 2)
        meta = yaml.safe_load(fm)
        if meta.get("images"):
            meta["images"] = [i for i in meta["images"] if i not in missing] or None
            if not meta["images"]:
                del meta["images"]
        for m in missing:
            body = re.sub(r"!\[[^\]]*\]\(\.\./\.\./" + re.escape(m) + r"[^)]*\)\s*", "", body)
        f.write_text(f"---\n{dump(meta)}---\n{body}", encoding="utf-8")
    cf_ = CONTENT / "collection.yaml"
    data = yaml.safe_load(cf_.read_text(encoding="utf-8"))
    for w in data["watches"]:
        if w.get("image") in missing:
            w["image"] = None
    head = cf_.read_text(encoding="utf-8").split("\n", 1)[0]
    cf_.write_text(head + "\n" + dump(data), encoding="utf-8")


# ---------------------------------------------------------------- main
class Dumper(yaml.SafeDumper):
    pass


Dumper.add_representer(str, lambda d, s: d.represent_scalar("tag:yaml.org,2002:str", s, style="|" if "\n" in s else None))


def dump(data) -> str:
    return yaml.dump(data, Dumper=Dumper, allow_unicode=True, sort_keys=False, width=120)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--offline", action="store_true")
    args = ap.parse_args()

    pages = {p["slug"]: p for p in load_api("pages", args.offline)}
    media = load_api("media", args.offline)
    if not pages:
        print("Ingen sider fundet", file=sys.stderr)
        return 1
    lib = MediaLib(media)
    kept = {s for s in pages if s not in SKIP and s not in RESOURCE_PAGES}

    PAGES.mkdir(parents=True, exist_ok=True)
    for f in PAGES.glob("*.md"):
        f.unlink()
    for slug in sorted(kept):
        meta, body = convert_page(pages[slug], lib, kept)
        (PAGES / f"{slug}.md").write_text(f"---\n{dump(meta)}---\n\n{body}", encoding="utf-8")

    collection = parse_collection(pages["my-collection"], lib, kept)
    (CONTENT / "collection.yaml").write_text(
        "# Samlingen – én post pr. ur. Skema og regler: specs/001-wordpress-migration/data-model.md\n"
        + dump({"rating_legend": {
            "+A": "Masterpieces – true treasures",
            "A": "Definitely A great watch",
            "B": "Better keep it…",
            "C": "Could be Considered for sale",
        }, "watches": collection}), encoding="utf-8")
    (CONTENT / "resources.yaml").write_text(dump({"groups": parse_resources(pages)}), encoding="utf-8")

    home = parse_home(pages["home"])
    site_file = CONTENT / "site.yaml"
    if not site_file.exists():
        site_file.write_text(dump({"title": "Watch Out", "tagline": "A world of watches", **home}), encoding="utf-8")

    missing = lib.download_all(args.offline)
    if missing and not args.offline:
        scrub_missing(set(missing))
    print(f"{len(kept)} sider, {len(collection)} ure, {len(lib.jobs)} mediefiler ({len(missing)} mangler)")
    for m in missing:
        print("  mangler:", m)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
