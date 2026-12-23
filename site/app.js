// Watch Out – frontend. Vanilla JS, ingen build. Al tekst escapes via html``; kun HTML fra vores egen
// build (data/pages/*.json, renderet fra Markdown i repoet) indsættes rå.

// ------------------------------------------------------------------ hjælpere
class Raw { constructor(s) { this.s = s; } }
const raw = (s) => new Raw(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (v) => (v == null || v === false ? "" : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(fmt).join("") : esc(v));
function html(strings, ...vals) {
  let out = "";
  strings.forEach((s, i) => { out += s; if (i < vals.length) out += fmt(vals[i]); });
  return raw(out);
}
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const main = () => $("#main");
const set = (el, h) => { el.innerHTML = fmt(h); };
const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show";
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.className = "toast"), 2200);
}

// ------------------------------------------------------------------ data
const state = {
  data: null,
  pageCache: new Map(),
  f: null,           // filtre for samlingen
  lastList: [],      // id'er i den aktuelle sortering (bruges af ← → på detaljesider)
  route: "",
};
const DEFAULT_F = () => ({ q: "", type: [], rating: [], era: [], brand: "", sort: "brand", view: "grid" });
const SORTS = {
  brand: { label: "Brand A–Z", fn: (a, b) => a.brand.localeCompare(b.brand) || (a.year_sort ?? 0) - (b.year_sort ?? 0) },
  oldest: { label: "Oldest first", fn: (a, b) => (a.year_sort ?? 9999) - (b.year_sort ?? 9999) || a.brand.localeCompare(b.brand) },
  newest: { label: "Newest first", fn: (a, b) => (b.year_sort ?? 0) - (a.year_sort ?? 0) || a.brand.localeCompare(b.brand) },
  rating: { label: "Rating", fn: (a, b) => RANK[a.rating] - RANK[b.rating] || a.brand.localeCompare(b.brand) },
  claude: { label: "Claude rating", fn: (a, b) => (a.claude?.rank ?? 1e9) - (b.claude?.rank ?? 1e9) || a.brand.localeCompare(b.brand) },
  caliber: { label: "Caliber", fn: (a, b) => a.caliber.localeCompare(b.caliber, undefined, { numeric: true }) },
};
const RANK = { "+A": 0, A: 1, B: 2, C: 3 };
const RATING_TEXT = { "+A": "Masterpiece", A: "Great watch", B: "Better keep it", C: "Could be considered for sale" };
const tcls = (t) => "t-" + String(t).replace(/[\s-]/g, "");
const rcls = (r) => "r-" + (r === "+A" ? "plusA" : r);
const decade = (w) => (w.year_sort == null ? null : Math.floor(w.year_sort / 10) * 10);
const title = (w) => [w.brand, w.model].filter(Boolean).join(" ");
const thumb = (w) => w.thumb || w.image;
const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

// Byggets version (sat af build.py) – holder app og data i takt trods browser-cache.
const BUILD = document.querySelector('meta[name="build"]')?.content || "dev";

async function loadData() {
  const res = await fetch(`data/index.json?v=${BUILD}`);
  if (!res.ok) throw new Error("Could not load data");
  const d = await res.json();
  for (const k of ["documents", "doc_categories", "videos", "library"]) d[k] ||= [];
  d.redirects ||= {};
  d.byId = new Map(d.watches.map((w) => [w.id, w]));
  d.pageBySlug = new Map(d.pages.map((p) => [p.slug, p]));
  d.brands = [...new Set(d.watches.map((w) => w.brand))].sort((a, b) => a.localeCompare(b));
  state.data = d;
}

async function loadPage(slug) {
  if (!state.pageCache.has(slug)) {
    state.pageCache.set(slug, fetch(`data/pages/${encodeURIComponent(slug)}.json?v=${BUILD}`).then((r) => (r.ok ? r.json() : null)));
  }
  return state.pageCache.get(slug);
}

// ------------------------------------------------------------------ router
function parseHash() {
  const h = (location.hash.replace(/^#/, "") || "/").split("#")[0];
  const [path, query = ""] = h.split("?");
  return { parts: path.split("/").filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(query) };
}

function fFromParams(p) {
  const f = DEFAULT_F();
  const list = (k) => (p.get(k) ? p.get(k).split(",").filter(Boolean) : []);
  f.q = p.get("q") || "";
  f.type = list("type"); f.rating = list("rating"); f.era = list("era").map(Number); 
  f.brand = p.get("brand") || "";
  f.sort = SORTS[p.get("sort")] ? p.get("sort") : "brand";
  f.view = p.get("view") === "table" ? "table" : "grid";
  return f;
}

function fToHash(f) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  for (const k of ["type", "rating", "era"]) if (f[k].length) p.set(k, f[k].join(","));
  if (f.brand) p.set("brand", f.brand);
  if (f.sort !== "brand") p.set("sort", f.sort);
  if (f.view !== "grid") p.set("view", f.view);
  const s = p.toString().replace(/%2C/g, ",");
  return "#/" + (s ? "?" + s : "");
}

const ROUTES = {
  "": renderCollection,
  w: renderWatch,
  p: renderPage,
  timeline: renderTimeline,
  brands: renderBrands,
  library: renderLibrary,
  add: renderAddRoute,
  edit: renderEditRoute,
  knowledge: () => location.replace("#/library"), // gamle menupunkter (før specs/003)
  links: () => location.replace("#/library/buying"),
  archive: renderArchive,
  about: renderAbout,
};

async function route() {
  const { parts, params } = parseHash();
  const key = parts[0] || "";
  const fn = ROUTES[key] || renderNotFound;
  const nav = { "": "collection", w: "collection", p: null }[key] ?? key;
  // "Edit this watch" i footeren på ur- og arkivsider (specs/005)
  const editSlug = key === "w" || (key === "p" && state.data?.pageBySlug.get(parts[1])?.kind === "watch") ? parts[1] : null;
  const fe = $("#footedit");
  fe.hidden = !editSlug;
  if (editSlug) fe.setAttribute("href", `#/edit/${encodeURIComponent(editSlug)}`);
  $$(".mainnav a").forEach((a) => a.classList.toggle("active", a.dataset.nav === nav));
  $("#mainnav").classList.remove("open");
  closeOverlay();
  const prev = state.route;
  state.route = location.hash;
  try {
    await fn(parts.slice(1), params);
  } catch (e) {
    console.error(e);
    set(main(), html`<div class="card empty"><h2>Something went wrong</h2><p class="muted">${e.message}</p></div>`);
  }
  if (!(key === "" && prev.startsWith("#/?") && location.hash.startsWith("#/"))) window.scrollTo(0, 0);
}

// ------------------------------------------------------------------ komponenter
function ratingBadge(r, extra = "") {
  return html`<span class="rating ${rcls(r)} ${extra}" title="${RATING_TEXT[r] || ""}">${r}</span>`;
}
function typeChip(t) { return html`<span class="chip ${tcls(t)}">${t}</span>`; }
// Claudes rating (specs/007): rang i samlingen + score ud af 100
function claudeMark(w) {
  const c = w.claude;
  return c ? html`<span class="ai-mark" title="Claude's rating: #${c.rank} in the collection, score ${fmtScore(c.score)}/100">Claude #${c.rank}</span>` : "";
}
const fmtScore = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
function claudeCard(w) {
  const c = w.claude;
  if (!c) return "";
  const m = state.data.claude_method || {};
  const total = Math.max(...state.data.watches.map((x) => x.claude?.rank || 0));
  const axis = (k, label) => html`<div class="cax" title="${m[k]?.text || ""}"><span class="cl">${label}</span>
    <span class="cbar" aria-hidden="true"><i style="width:${c[k] * 10}%"></i></span><span class="cv">${c[k]}<span class="muted">/10</span></span></div>`;
  return html`<div class="card claudecard">
    <div class="chead"><div><div class="k">Claude's rating</div><div class="v">#${c.rank} <span class="muted">of ${total}</span></div></div>
      <div class="cscore"><strong>${fmtScore(c.score)}</strong><span class="muted small">/100</span></div></div>
    ${axis("history", "History")}${axis("rarity", "Rarity")}${axis("quality", "Quality")}
    ${c.note ? html`<p class="cnote small">${c.note}</p>` : ""}
    ${c.review ? html`<p class="creview tiny muted">${{ deep: "In-depth review", auto: "Automatic first rating" }[c.review] || "Individual review"} · ${c.confidence} confidence · 2026</p>` : ""}
    <details class="cmethod small"><summary>How Claude scores</summary>
      <p class="muted">Each axis is scored 0–10. Score = history 43.75% + rarity 31.25% + quality 25%, out of 100. The collector's own rating and the watch's condition are not part of it. The top 50 were reviewed in depth, the rest individually – a desk review, not a physical authentication.</p>
      <dl>${[["history", "History"], ["rarity", "Rarity"], ["quality", "Quality"]].map(([k, l]) => html`<dt>${l}</dt><dd class="muted">${m[k]?.text || ""}</dd>`)}</dl>
    </details>
  </div>`;
}

function img(src, alt = "", cls = "") {
  return src ? html`<img src="${src}" alt="${alt}" loading="lazy" decoding="async" class="${cls}">` : "";
}

function watchCard(w) {
  return html`<a class="wcard" href="#/w/${w.id}">
    <div class="ph">${img(thumb(w), title(w))}</div>
    ${ratingBadge(w.rating)}
    <div class="bd">
      <span class="b">${w.brand}</span>
      <span class="m">${w.model || w.caliber}</span>
      <span class="s">${w.year} · ${w.caliber}</span>
      <span class="ft">${typeChip(w.type)}${claudeMark(w)}</span>
    </div>
  </a>`;
}

function pageCard(p) {
  const s = p.specs || {};
  return html`<a class="wcard" href="#/p/${p.slug}">
    <div class="ph">${p.thumb ? img(p.thumb, p.title) : ""}</div>
    <div class="bd">
      <span class="b">${s.brand || ""}</span>
      <span class="m">${p.title}</span>
      <span class="s">${[s.year, s.caliber].filter(Boolean).join(" · ")}</span>
    </div>
  </a>`;
}

function dialSvg() {
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i * 6 * Math.PI) / 180, r1 = i % 5 ? 88 : 80;
    return `<line x1="${100 + 94 * Math.sin(a)}" y1="${100 - 94 * Math.cos(a)}" x2="${100 + r1 * Math.sin(a)}" y2="${100 - r1 * Math.cos(a)}" stroke="currentColor" stroke-width="${i % 5 ? 1 : 3}"/>`;
  }).join("");
  return raw(`<svg class="dial" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="97" fill="none" stroke="currentColor" stroke-width="2"/>${ticks}<line class="sec" x1="100" y1="118" x2="100" y2="22" stroke="currentColor" stroke-width="2"/><circle cx="100" cy="100" r="5" fill="currentColor"/></svg>`);
}

// ------------------------------------------------------------------ samlingen
function matches(w, f, skip = "") {
  if (skip !== "type" && f.type.length && !f.type.includes(w.type)) return false;
  if (skip !== "rating" && f.rating.length && !f.rating.includes(w.rating)) return false;
  if (skip !== "era" && f.era.length && !f.era.includes(decade(w))) return false;
  if (skip !== "brand" && f.brand && w.brand !== f.brand) return false;
  if (f.q) {
    const hay = norm([w.brand, w.model, w.year, w.caliber, w.type, ...(w.notes || []), w.specs?.details].join(" "));
    if (!norm(f.q).split(/\s+/).every((t) => hay.includes(t))) return false;
  }
  return true;
}

function filtered(f) {
  return state.data.watches.filter((w) => matches(w, f)).sort(SORTS[f.sort].fn);
}

function renderCollection(_, params) {
  const d = state.data;
  state.f = fFromParams(params);
  const ws = d.watches;
  const years = ws.map((w) => w.year_sort).filter(Boolean);
  const oldest = Math.min(...years);
  const calibers = new Set(ws.map((w) => w.caliber.toLowerCase())).size;
  const masters = ws.filter((w) => w.rating === "+A").length;
  const site = d.site;

  set(main(), html`
    <section class="hero">
      <div class="hero-main">
        ${dialSvg()}
        <div class="eyebrow">A private collection</div>
        <h1>${site.title} – ${site.tagline.toLowerCase()}</h1>
        <p class="lead">${site.intro}</p>
        <div class="row">
          <a class="btn btn-primary" href="#/?rating=%2BA">See the masterpieces</a>
          <a class="btn" href="#/timeline">Walk the timeline</a>
          <a class="btn" href="#/library">Read & learn</a>
          <button class="btn" data-action="install" data-install ${canInstall() ? "" : "hidden"}>⤓ Install app</button>
        </div>
        <div class="kpis">
          <a class="kpi" href="#/"><div class="v">${ws.length}</div><div class="l">watches in the collection</div></a>
          <a class="kpi" href="#/brands"><div class="v">${d.brands.length}</div><div class="l">brands</div></a>
          <a class="kpi" href="#/timeline"><div class="v">${oldest}s</div><div class="l">oldest decade</div></a>
          <a class="kpi" href="#/?rating=%2BA"><div class="v">${masters}</div><div class="l">masterpieces (+A)</div></a>
          <a class="kpi" href="#/?sort=caliber&view=table"><div class="v">${calibers}</div><div class="l">calibers</div></a>
        </div>
      </div>
    </section>
    <section class="card" id="collection" aria-label="Collection">
      <div class="toolbar">
        <input class="search" type="search" placeholder="Search brand, model, caliber, year…" value="${state.f.q}" data-f="q" aria-label="Search the collection">
        <select class="select" data-f="brand" aria-label="Brand"><option value="">All brands</option>${d.brands.map((b) => html`<option ${b === state.f.brand ? "selected" : ""}>${b}</option>`)}</select>
        <select class="select" data-f="sort" aria-label="Sort">${Object.entries(SORTS).map(([k, s]) => html`<option value="${k}" ${k === state.f.sort ? "selected" : ""}>${s.label}</option>`)}</select>
        <span class="spacer"></span>
        ${OWNER() ? html`<a class="btn btn-primary btn-sm" href="#/add">+ Add watch</a>` : ""}
        <div class="seg" role="group" aria-label="View">
          <button data-view="grid" aria-pressed="${state.f.view === "grid"}">▦ Grid</button>
          <button data-view="table" aria-pressed="${state.f.view === "table"}">☰ Table</button>
        </div>
      </div>
      <div class="facets" id="facets"></div>
      <div class="resultbar" id="resultbar"></div>
      <div id="results"></div>
    </section>
    <p class="muted small" style="margin-top:12px">*) Rating is the collector's own, very subjective system: ${d.ratings.map((r) => html`<b>${r}</b> ${d.rating_legend[r]}; `)}
      “Claude #” is Claude's own ranking of the collection by history, rarity and quality – see it on each watch.</p>
  `);
  bindCollection();
  renderResults();
}

function facetChips(key, values, label, fmtv = (v) => v) {
  const f = state.f;
  const counts = new Map();
  for (const w of state.data.watches) {
    if (!matches(w, f, key)) continue;
    const vs = [key === "era" ? decade(w) : w[key]];
    for (const v of vs) counts.set(v, (counts.get(v) || 0) + 1);
  }
  return html`<div class="facet" role="group" aria-label="${label}"><span class="facet-l">${label}</span>
    ${values.map((v) => {
      const on = f[key].includes(v);
      const n = counts.get(v) || 0;
      return html`<button class="togglechip" data-facet="${key}" data-v="${v}" aria-pressed="${on}" ${!n && !on ? "disabled" : ""}>${fmtv(v)}<span class="n">${n}</span></button>`;
    })}</div>`;
}

// Claude-rating (specs/007): én knap, der sorterer hele oversigten efter Claudes rang 1–164
function claudeFacet() {
  const on = state.f.sort === "claude";
  return html`<div class="facet"><span class="facet-l">Claude</span>
    <button class="togglechip" data-claude-sort aria-pressed="${on}" title="Sort the whole collection by Claude's rating, #1 first">${on ? "Sorted #1 → #" + Math.max(...state.data.watches.map((w) => w.claude?.rank || 0)) : "Sort by Claude rating"}</button></div>`;
}

function renderResults() {
  const f = state.f;
  const d = state.data;
  const list = filtered(f);
  state.lastList = list.map((w) => w.id);
  const eras = [...new Set(d.watches.map(decade))].filter((x) => x != null).sort();
  const types = d.types.filter((t) => d.watches.some((w) => w.type === t));
  set($("#facets"), html`
    ${facetChips("rating", d.ratings, "Rating")}
    ${facetChips("type", types, "Movement")}
    ${facetChips("era", eras, "Era", (e) => `${e}s`)}
    ${claudeFacet()}
  `);
  const active = f.q || f.brand || f.type.length || f.rating.length || f.era.length;
  set($("#resultbar"), html`<span><strong>${list.length}</strong> of ${d.watches.length} watches</span>
    ${active ? html`<button class="linkbtn" data-action="clear">Clear filters</button>` : ""}
    <span class="spacer"></span>
    <button class="btn btn-sm btn-ghost" data-action="share" title="Copy a link to this view">⧉ Share view</button>`);
  const box = $("#results");
  if (!list.length) {
    set(box, html`<div class="empty"><h2>No watches match</h2><p class="muted">Try removing a filter – or <button class="linkbtn" data-action="clear">clear them all</button>.</p></div>`);
    return;
  }
  if (f.view === "table") {
    const th = (k, label) => html`<th ${f.sort === k ? raw('aria-sort="ascending"') : ""}><button data-sort="${k}">${label}${f.sort === k ? " ↓" : ""}</button></th>`;
    set(box, html`<div class="tablewrap"><table class="grid"><thead><tr>
      <th class="th-img"></th>${th("brand", "Brand")}<th>Model</th>${th("oldest", "Year")}${th("caliber", "Caliber")}<th>Type</th>${th("rating", "Rating")}${th("claude", "Claude")}
    </tr></thead><tbody>
      ${list.map((w) => html`<tr class="click" data-href="#/w/${w.id}">
        <td>${img(thumb(w), "")}</td><td class="wname">${w.brand}</td>
        <td><a href="#/w/${w.id}">${w.model || "—"}</a>${w.notes?.length ? html`<div class="muted tiny">${w.notes[0]}</div>` : ""}</td>
        <td>${w.year}</td><td class="mono">${w.caliber}</td><td>${typeChip(w.type)}</td><td>${ratingBadge(w.rating)}</td><td class="nowrap">${w.claude ? html`<strong>#${w.claude.rank}</strong> <span class="muted small">${fmtScore(w.claude.score)}</span>` : ""}</td>
      </tr>`)}
    </tbody></table></div>`);
  } else {
    set(box, html`<div class="wgrid">${list.map(watchCard)}</div>`);
  }
}

function updateFilters(mut) {
  mut(state.f);
  const h = fToHash(state.f);
  history.replaceState(null, "", h);
  state.route = h;
  renderResults();
}

function bindCollection() {
  const sec = $("#collection");
  let t;
  sec.addEventListener("input", (e) => {
    const k = e.target.dataset.f;
    if (k === "q") { clearTimeout(t); t = setTimeout(() => updateFilters((f) => (f.q = e.target.value.trim())), 120); }
  });
  sec.addEventListener("change", (e) => {
    const k = e.target.dataset.f;
    if (k === "brand" || k === "sort") updateFilters((f) => (f[k] = e.target.value));
  });
  sec.addEventListener("click", (e) => {
    if (e.target.closest("[data-claude-sort]")) {
      updateFilters((f) => { f.sort = f.sort === "claude" ? "brand" : "claude"; });
      const sel = $('select[data-f="sort"]', sec);
      if (sel) sel.value = state.f.sort;
      return;
    }
    const chip = e.target.closest("[data-facet]");
    if (chip) {
      const k = chip.dataset.facet;
      const v = k === "era" ? Number(chip.dataset.v) : chip.dataset.v;
      updateFilters((f) => { f[k] = f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]; });
      return;
    }
    const view = e.target.closest("[data-view]");
    if (view) {
      $$("[data-view]", sec).forEach((b) => b.setAttribute("aria-pressed", b === view));
      updateFilters((f) => (f.view = view.dataset.view));
      return;
    }
    const s = e.target.closest("[data-sort]");
    if (s) { updateFilters((f) => (f.sort = s.dataset.sort)); $("[data-f=sort]", sec).value = state.f.sort; return; }
    const act = e.target.closest("[data-action]")?.dataset.action;
    if (act === "clear") {
      updateFilters((f) => Object.assign(f, DEFAULT_F(), { view: f.view, sort: f.sort }));
      $("[data-f=q]", sec).value = ""; $("[data-f=brand]", sec).value = "";
      return;
    }
    if (act === "share") { copyLink(); return; }
    const row = e.target.closest("tr[data-href]");
    if (row && !e.target.closest("a")) location.hash = row.dataset.href;
  });
}

function copyLink() {
  navigator.clipboard?.writeText(location.href).then(() => toast("Link copied"), () => toast(location.href));
}

// ------------------------------------------------------------------ ur
async function renderWatch([id]) {
  const d = state.data;
  const w = d.byId.get(id);
  if (!w && d.redirects?.[id]) { location.replace(d.redirects[id]); return; } // slettet ur (specs/012)
  if (!w) return renderNotFound();
  const page = w.page ? await loadPage(w.page) : null;
  const imgs = w.images.length ? w.images : [w.image].filter(Boolean);
  const specs = w.specs || {};
  const list = state.lastList.length ? state.lastList : [...d.watches].sort(SORTS.brand.fn).map((x) => x.id);
  const i = list.indexOf(id);
  const prev = i > 0 ? list[i - 1] : null;
  const next = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
  const sameBrand = d.watches.filter((x) => x.brand === w.brand && x.id !== w.id);
  const calKey = norm(w.caliber).replace(/^cal\.?\s*/, "");
  const sameCal = d.watches.filter((x) => x.id !== w.id && x.brand !== w.brand && norm(x.caliber).replace(/^cal\.?\s*/, "") === calKey);
  const details = (specs.details || "").split(" · ").filter(Boolean);
  const links = w.links || [];

  set(main(), html`
    <div class="crumbs"><a href="${fToHash(state.f || DEFAULT_F())}">Collection</a><span>›</span><a href="#/?brand=${encodeURIComponent(w.brand)}">${w.brand}</a><span>›</span><span>${w.model}</span></div>
    <div class="detail">
      <div class="gallery">
        <button class="main" data-lb="0" aria-label="Open image full screen">${img(imgs[0], title(w))}${imgs.length > 1 ? html`<span class="count">1 / ${imgs.length}</span>` : ""}</button>
        ${imgs.length > 1 ? html`<div class="thumbs">${imgs.map((src, n) => html`<button data-thumb="${n}" aria-current="${n === 0}" aria-label="Image ${n + 1}">${img(src, "")}</button>`)}</div>` : ""}
      </div>
      <aside class="side">
        <div class="titleblock">
          <div class="row"><span class="spacer"></span>
            ${editButton(w.id)}
            <div class="pager">
              <a class="btn btn-sm btn-ghost" ${prev ? raw(`href="#/w/${esc(prev)}"`) : raw('aria-disabled="true"')} title="Previous (←)">←</a>
              <a class="btn btn-sm btn-ghost" ${next ? raw(`href="#/w/${esc(next)}"`) : raw('aria-disabled="true"')} title="Next (→)">→</a>
            </div>
          </div>
          <h1>${brandTitle(w.brand, w.model || w.caliber)}</h1>
          <div class="row">${typeChip(w.type)}<span class="pill">${w.year}</span><span class="pill mono">${w.caliber}</span>${claudeMark(w)}</div>
        </div>
        ${w.notes?.length ? html`<ul class="notes">${w.notes.map((n) => html`<li>${n}</li>`)}</ul>` : ""}
        <div class="card ratingcard">${ratingBadge(w.rating)}<div><div class="k">Collector's rating</div><div class="v">${d.rating_legend[w.rating]}</div></div></div>
        ${claudeCard(w)}
        <div class="card">
          <dl class="specs">
            <dt>Brand</dt><dd><a href="#/?brand=${encodeURIComponent(w.brand)}">${w.brand}</a></dd>
            <dt>Model</dt><dd>${specs.model || w.model}</dd>
            <dt>Year</dt><dd>${specs.year || w.year}</dd>
            <dt>Caliber</dt><dd>${specs.caliber || w.caliber}</dd>
            <dt>Movement</dt><dd>${w.type}</dd>
            ${details.length ? html`<dt>Details</dt><dd>${details.map((x) => html`<span class="sub">${x}</span>`)}</dd>` : ""}
          </dl>
        </div>
        ${links.length ? html`<div class="card"><div class="card-head"><h3>Links & references</h3></div><ul class="links">
          ${links.map(linkItem)}
        </ul></div>` : ""}
        <div class="row"><button class="btn btn-sm" data-action="share">⧉ Copy link</button>${page?.meta?.source?.modified ? html`<span class="muted tiny">Write-up last updated ${page.meta.source.modified}</span>` : ""}</div>
      </aside>
      ${page && page.html.trim() ? html`<article class="article prose">${raw(page.html)}</article>` : ""}
    </div>
    ${sameBrand.length ? html`<div class="section-title"><h2>More ${w.brand}</h2><a href="#/?brand=${encodeURIComponent(w.brand)}">See all ${sameBrand.length + 1} →</a></div>
      <div class="rail">${sameBrand.sort(SORTS.oldest.fn).map(watchCard)}</div>` : ""}
    ${sameCal.length ? html`<div class="section-title"><h2>Same caliber, other brands</h2></div><div class="rail">${sameCal.map(watchCard)}</div>` : ""}
  `);
  bindGallery(imgs, title(w));
  bindProse();
  main().addEventListener("click", (e) => { if (e.target.closest("[data-action=share]")) copyLink(); });
}

function linkItem(l) {
  const ext = /^https?:/.test(l.url);
  const ic = l.kind === "search" ? "⌕" : l.kind === "reference" ? "⚙" : ext ? "↗" : l.url.endsWith(".pdf") ? "▤" : "→";
  return html`<li><a href="${l.url}" ${ext || l.url.startsWith("media/") ? raw('target="_blank" rel="noopener"') : ""}><span class="ic">${ic}</span><span>${l.label}</span><span class="h">${ext ? hostOf(l.url) : "on this site"}</span></a></li>`;
}

function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }

function bindGallery(imgs, alt) {
  let cur = 0;
  const show = (n) => {
    cur = n;
    const m = $(".gallery .main");
    if (!m) return;
    $("img", m).src = imgs[n];
    const c = $(".count", m); if (c) c.textContent = `${n + 1} / ${imgs.length}`;
    m.dataset.lb = n;
    $$(".thumbs button").forEach((b) => b.setAttribute("aria-current", Number(b.dataset.thumb) === n));
  };
  $$(".thumbs button").forEach((b) => b.addEventListener("click", () => show(Number(b.dataset.thumb))));
  $(".gallery .main")?.addEventListener("click", () => openLightbox(imgs, cur, alt, show));
}

function bindProse() {
  $$("[data-yt] .yt-play").forEach((b) => b.addEventListener("click", () => {
    const id = b.closest("[data-yt]").dataset.yt;
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1`;
    f.allow = "autoplay; encrypted-media; picture-in-picture";
    f.allowFullscreen = true;
    f.title = b.getAttribute("aria-label") || "Video";
    b.replaceWith(f);
  }));
  $$("[data-pdf]").forEach((b) => b.addEventListener("click", () => openPdf(b.dataset.pdf, b.closest(".doc")?.querySelector("strong")?.textContent)));
  const pics = $$(".prose img").filter((i) => !i.closest("a"));
  pics.forEach((im, n) => { im.style.cursor = "zoom-in"; im.addEventListener("click", () => openLightbox(pics.map((p) => p.src), n, "")); });
}

// ------------------------------------------------------------------ sider (artikler + arkiv)
async function renderPage([slug]) {
  const d = state.data;
  const slugs = d.pageBySlug;
  const meta = slugs.get(slug);
  if (!meta && d.redirects?.[slug]) { location.replace(d.redirects[slug]); return; }
  if (!meta) return renderNotFound();
  if (meta.watch) { location.replace(`#/w/${meta.watch}`); return; }
  const page = await loadPage(slug);
  if (meta.kind === "watch") {
    const m = page.meta;
    const s = m.specs || {};
    const imgs = m.images || [];
    const details = (s.details || "").split(" · ").filter(Boolean);
    set(main(), html`
      <div class="crumbs"><a href="#/archive">Archive</a><span>›</span><span>${m.title}</span></div>
      <div class="detail">
        <div class="gallery">
          ${imgs.length ? html`<button class="main" data-lb="0" aria-label="Open image full screen">${img(imgs[0], m.title)}${imgs.length > 1 ? html`<span class="count">1 / ${imgs.length}</span>` : ""}</button>` : ""}
          ${imgs.length > 1 ? html`<div class="thumbs">${imgs.map((src, n) => html`<button data-thumb="${n}" aria-current="${n === 0}">${img(src, "")}</button>`)}</div>` : ""}
        </div>
        <aside class="side">
          <div class="titleblock"><div class="row"><span class="spacer"></span>${editButton(slug)}</div><h1>${brandTitle(s.brand, m.title)}</h1>
            <div class="row"><span class="pill">Previously in the collection</span>${s.year ? html`<span class="pill">${s.year}</span>` : ""}</div></div>
          <div class="card"><dl class="specs">
            ${Object.entries(s).filter(([k]) => k !== "details").map(([k, v]) => html`<dt>${k[0].toUpperCase() + k.slice(1)}</dt><dd>${v}</dd>`)}
            ${details.length ? html`<dt>Details</dt><dd>${details.map((x) => html`<span class="sub">${x}</span>`)}</dd>` : ""}
          </dl></div>
          ${m.links?.length ? html`<div class="card"><div class="card-head"><h3>Links & references</h3></div><ul class="links">
            ${m.links.map(linkItem)}</ul></div>` : ""}
        </aside>
        ${page.html.trim() ? html`<article class="article prose">${raw(page.html)}</article>` : ""}
      </div>
    `);
    bindGallery(imgs, m.title);
  } else {
    const topic = topicFor("guides", slug);
    const siblings = d.pages.filter((p) => p.kind === "article" && p.slug !== slug);
    set(main(), html`
      <div class="crumbs"><a href="#/library">Library</a>${topic ? html`<span>›</span><a href="#/library/${topic.id}">${topic.title}</a>` : ""}</div>
      <article class="article prose solo">
        <h1>${page.meta.title}</h1>
        ${raw(page.html)}
      </article>
      ${siblings.length ? html`<div class="section-title"><h2>More guides</h2></div>
        <div class="kgrid">${siblings.map((p) => html`<a class="linkcard" href="#/p/${p.slug}"><span class="lc-t">${p.title}</span><span class="lc-h">→</span></a>`)}</div>` : ""}
    `);
  }
  bindProse();
}

// ------------------------------------------------------------------ tidslinje
function renderTimeline() {
  const d = state.data;
  const by = new Map();
  for (const w of d.watches) {
    const k = decade(w);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(w);
  }
  const keys = [...by.keys()].sort((a, b) => a - b);
  set(main(), html`
    <div class="page-head" style="margin-bottom:18px"><h1>Timeline</h1>
      <p class="muted" style="margin-top:6px">${d.watches.length} watches across ${keys.length} decades – from wartime manual winders through the electric and tuning-fork era to today's homages.</p></div>
    <div class="card card-pad">
      ${keys.map((k) => {
        const ws = by.get(k).sort(byRatingInDecade);
        const mix = d.types.map((t) => [t, ws.filter((w) => w.type === t).length]).filter(([, n]) => n);
        return html`<section class="decade" id="d${k}">
          <div><a href="#/?era=${k}" class="y" style="text-decoration:none">${k}s<small>${plural(ws.length, "watch", "watches")}</small></a>
            <div class="stacked" title="${mix.map(([t, n]) => `${t}: ${n}`).join(", ")}">${mix.map(([t, n]) => html`<span class="${tcls(t)}" style="flex:${n};background:var(--c)"></span>`)}</div></div>
          <div class="dstrip">${ws.map((w) => html`<a href="#/w/${w.id}" title="${title(w)} (${w.year})${w.rating ? ` · ${w.rating}` : ""}${w.claude ? ` · Claude #${w.claude.rank}` : ""}">${img(thumb(w), title(w))}<div class="c"><b>${w.brand}</b>${w.model || w.caliber}</div></a>`)}</div>
        </section>`;
      })}
    </div>
  `);
  state.lastList = keys.flatMap((k) => by.get(k).map((w) => w.id)); // samme rækkefølge som på siden
}

/** Inden for et årti: samlerens rating først (+A yderst til venstre), så Claudes rang, så årstal. */
const byRatingInDecade = (a, b) => (RANK[a.rating] ?? 9) - (RANK[b.rating] ?? 9)
  || (a.claude?.rank ?? 1e9) - (b.claude?.rank ?? 1e9) || SORTS.oldest.fn(a, b);

// ------------------------------------------------------------------ mærker
function renderBrands() {
  const d = state.data;
  const groups = d.brands.map((b) => {
    const ws = d.watches.filter((w) => w.brand === b);
    return { b, ws, best: ws.map((w) => w.rating).sort((x, y) => RANK[x] - RANK[y])[0], from: Math.floor(Math.min(...ws.map((w) => w.year_sort || 9999)) / 10) * 10 };
  }).sort((a, b) => b.ws.length - a.ws.length || a.b.localeCompare(b.b));
  const max = groups[0].ws.length;
  const types = d.types.map((t) => [t, d.watches.filter((w) => w.type === t).length]).filter(([, n]) => n);
  set(main(), html`
    <div style="margin-bottom:18px"><h1>Brands</h1><p class="muted" style="margin-top:6px">${d.brands.length} brands. Certina and Seiko lead the way.</p></div>
    <div class="hero" style="grid-template-columns:1fr 1fr">
      <div class="card card-pad"><h3 style="margin-bottom:12px">Largest brands</h3><div class="bars">
        ${groups.slice(0, 8).map((g) => html`<a class="barrow" href="#/?brand=${encodeURIComponent(g.b)}" style="text-decoration:none;color:inherit"><span>${g.b}</span><span class="bar"><span style="width:${(g.ws.length / max) * 100}%"></span></span><span class="muted">${g.ws.length}</span></a>`)}
      </div></div>
      <div class="card card-pad"><h3 style="margin-bottom:12px">Movements</h3><div class="bars">
        ${types.map(([t, n]) => html`<a class="barrow ${tcls(t)}" href="#/?type=${encodeURIComponent(t)}" style="text-decoration:none;color:inherit"><span>${t}</span><span class="bar"><span style="width:${(n / types[0][1]) * 100}%"></span></span><span class="muted">${n}</span></a>`)}
      </div></div>
    </div>
    <div class="toolbar card" style="position:static;border-radius:10px;margin-bottom:14px"><input class="search" type="search" placeholder="Filter brands…" id="bfilter" aria-label="Filter brands"></div>
    <div class="bgrid" id="bgrid">
      ${groups.map((g) => html`<a class="card bcard" href="#/?brand=${encodeURIComponent(g.b)}" data-name="${norm(g.b)}">
        <div><div class="n">${g.b}</div><div class="c">${plural(g.ws.length, "watch", "watches")} · since ${g.from}s</div></div>
        <div class="mosaic">${g.ws.slice(0, 3).map((w) => img(thumb(w), ""))}</div>
      </a>`)}
    </div>
  `);
  $("#bfilter").addEventListener("input", (e) => {
    const q = norm(e.target.value);
    $$("#bgrid .bcard").forEach((c) => (c.hidden = !c.dataset.name.includes(q)));
  });
}

// ------------------------------------------------------------------ tilføj ur (specs/004)
// add.js indlæses først, når siden bruges, og får app.js' hjælpere med (én modul-instans).
const loadAdd = () => import(`./add.js?v=${BUILD}`);
const OWNER = () => !!localStorage.getItem("wo.gh.token");

const editorCtx = () => ({ html, raw, set, main, $, $$, state, toast, ratingBadge, typeChip, openOverlay, closeOverlay, loadPage, BUILD, notFound: renderNotFound });

async function renderAddRoute() {
  (await loadAdd()).renderAdd(editorCtx());
}

async function renderEditRoute([slug]) {
  if (!slug) return renderNotFound();
  await (await loadAdd()).renderEdit(editorCtx(), slug);
}

/** Mærke og model i samme titel og størrelse – mærket fremhævet i farve. Titler, der allerede starter med mærket, gentager det ikke. */
function brandTitle(brand, name) {
  const b = String(brand || "");
  const n = String(name || "");
  const rest = b && n.toLowerCase().startsWith(b.toLowerCase() + " ") ? n.slice(b.length + 1) : n === b ? "" : n;
  return html`<span class="hb">${b}</span>${rest ? " " + rest : ""}`;
}

const editButton = (slug) => (OWNER() ? html`<a class="btn btn-sm editbtn" href="#/edit/${slug}" title="Edit this watch">✎ Edit</a>` : "");

// ------------------------------------------------------------------ library (specs/006: emner)
const LIB_ICONS = {
  hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  hash: '<path d="M9 3 7 21M17 3l-2 18M4 8.5h17M3 15.5h17"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 0 5.2 5.2L21 13l-8 8-3-3 8-8M14.5 6.5 9 1 7 3l5.5 5.5M3 21l5-5"/>',
  tag: '<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.4"/>',
  book: '<path d="M4 4.5A2 2 0 0 1 6 3h14v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 0 2 1h14"/>',
};

function topicIcon(t) {
  const svg = LIB_ICONS[t.icon];
  return svg
    ? html`<span class="ticon" aria-hidden="true">${raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`)}</span>`
    : html`<span class="ticon txt" aria-hidden="true">${t.icon || t.title[0]}</span>`;
}

function topicCounts(t) {
  return [
    [t.guides.length, "guide", "guides"],
    [t.videos.length, "video", "videos"],
    [(t.documents || []).length, "PDF", "PDFs"],
    [(t.interactive || []).length, "interactive", "interactive"],
    [(t.tips || []).length, "tip", "tips"],
    [(t.links || []).length, "link", "links"],
  ].filter(([n]) => n).map(([n, a, b]) => plural(n, a, b));
}

function backlinks(pages) {
  if (!pages?.length) return "";
  return html`<span class="from small">From ${pages.map((p, i) => html`${i ? ", " : ""}<a href="#/p/${p.slug}">${p.title}</a>`)}</span>`;
}

function docRow(doc, hl) {
  const cat = state.data.doc_categories.find((c) => c.id === doc.category)?.title;
  return html`<div class="doc libdoc${hl ? " hl" : ""}" id="doc-${doc.id}">
    <span class="doc-ic" aria-hidden="true">PDF</span>
    <div class="doc-t"><strong>${doc.title}</strong>
      <span class="muted small">${[cat, doc.brand, doc.author, fmtSize(doc.size)].filter(Boolean).join(" · ")}</span>
      ${doc.note_html ? html`<div class="note small">${raw(doc.note_html)}</div>` : ""}
      ${backlinks(doc.pages)}</div>
    <div class="doc-a"><button type="button" class="btn btn-sm" data-pdf="${doc.file}">Read</button>
    <a class="btn btn-sm btn-ghost" href="${doc.file}" target="_blank" rel="noopener" download>Download</a></div>
  </div>`;
}

function videoCard(v) {
  return html`<figure class="card vcard embed yt" data-yt="${v.id}">
    <button type="button" class="yt-play" aria-label="Play video: ${v.title}" style="background-image:url(https://i.ytimg.com/vi/${v.id}/hqdefault.jpg)"><span class="yt-icon" aria-hidden="true"></span></button>
    <figcaption><strong>${v.title}</strong>
      ${v.caption ? html`<span class="muted small">${v.caption}</span>` : ""}
      ${backlinks(v.pages)}</figcaption>
  </figure>`;
}

function guideCard(g) {
  const c = g.counts;
  const meta = [[c.videos, "video", "videos"], [c.links, "link", "links"], [c.images, "image", "images"]]
    .filter(([n]) => n).map(([n, a, b]) => plural(n, a, b)).join(" · ");
  return html`<a class="card guide" href="#/p/${g.slug}">
    <span class="kicker">Guide${meta ? html` · ${meta}` : ""}</span>
    <h3>${g.title}</h3>
    ${g.summary ? html`<p class="muted small">${g.summary}</p>`
      : g.covers.length ? html`<ul class="covers small">${g.covers.slice(0, 5).map((x) => html`<li>${x}</li>`)}</ul>` : ""}
    <span class="small more">Read →</span></a>`;
}

const linkRow = (it) => html`<a class="lrow" href="${it.url}" target="_blank" rel="noopener">
  <span class="lr-t">${it.name}<span class="lr-h">${it.name.toLowerCase().includes(hostOf(it.url)) ? "" : hostOf(it.url)} ↗</span></span>${it.note ? html`<span class="small muted">${it.note}</span>` : ""}</a>`;

function libSection(id, title, n, body) {
  return n ? html`<section class="libsec" id="sec-${id}"><div class="section-title"><h2>${title}</h2><span class="muted small">${n}</span></div>${body}</section>` : "";
}

function topicFor(kind, id) {
  return state.data.library.find((t) => (t[kind] || []).some((x) => (x.slug || x) === id));
}

// Søgning på tværs af hele Library – alt, hvad der står i emnerne
function libItems() {
  if (libItems.cache) return libItems.cache;
  const d = state.data, out = [];
  const vids = new Map(d.videos.map((v) => [v.id, v]));
  const docs = new Map(d.documents.map((x) => [x.id, x]));
  for (const t of d.library) {
    for (const g of t.guides) out.push({ k: "Guide", t: g.title, s: g.summary || g.covers.join(" · "), href: `#/p/${g.slug}`, topic: t, hay: norm(`${g.title} ${g.summary || ""} ${g.covers.join(" ")}`) });
    for (const id of t.videos) { const v = vids.get(id); if (v) out.push({ k: "Video", t: v.title, s: v.caption || "", href: `#/library/${t.id}`, topic: t, hay: norm(`${v.title} ${v.caption || ""} video`) }); }
    for (const id of t.documents || []) { const x = docs.get(id); if (x) out.push({ k: "PDF", t: x.title, s: [x.brand, x.author].filter(Boolean).join(" · "), href: `#/library/doc/${x.id}`, topic: t, hay: norm(`${x.title} ${x.brand || ""} ${x.author || ""} pdf manual`) }); }
    for (const x of t.interactive || []) out.push({ k: "Interactive", t: x.title, s: x.text || "", href: x.url, ext: true, topic: t, hay: norm(`${x.title} ${x.text || ""}`) });
    for (const x of t.tips || []) out.push({ k: "Tip", t: x.title, s: x.text, href: `#/library/${t.id}`, topic: t, hay: norm(`${x.title} ${x.text}`) });
    for (const x of t.links || []) out.push({ k: "Link", t: x.name, s: x.note || hostOf(x.url), href: x.url, ext: true, topic: t, hay: norm(`${x.name} ${x.note || ""} ${hostOf(x.url)}`) });
  }
  // samme ting kan stå i flere emner – vis den én gang
  const seen = new Set();
  return (libItems.cache = out.filter((i) => !seen.has(i.k + i.href) && seen.add(i.k + i.href)));
}

function renderLibSearch(q) {
  const box = $("#libresults");
  if (!box) return;
  const toks = norm(q).split(/\s+/).filter(Boolean);
  $("#libtopics").hidden = !!toks.length;
  if (!toks.length) { box.hidden = true; return; }
  const hits = libItems().filter((i) => toks.every((t) => i.hay.includes(t)));
  box.hidden = false;
  set(box, hits.length ? html`<p class="muted small">${plural(hits.length, "result", "results")}</p><div class="lhits">${hits.slice(0, 60).map((i) => html`
    <a class="lhit" href="${i.href}" ${i.ext ? raw('target="_blank" rel="noopener"') : ""}>
      <span class="pill">${i.k}</span><span class="lh-t"><strong>${i.t}${i.ext ? " ↗" : ""}</strong>${i.s ? html`<span class="small muted">${i.s}</span>` : ""}</span>
      <span class="small muted lh-topic">${i.topic.title}</span></a>`)}</div>`
    : html`<p class="muted">Nothing in the library matches “${q}”. Try the search (⌘K) for watches.</p>`);
}

function renderLibrary(parts) {
  const d = state.data;
  const [a, b] = parts;
  // gamle faner (specs/003) og dokument-links
  if (a === "doc" || (a === "documents" && b)) {
    const t = topicFor("documents", b);
    return t ? renderTopic(t, b) : renderNotFound();
  }
  if (a === "interactive") return location.replace("#/library/seiko");
  if (["guides", "documents", "videos", "links"].includes(a)) return location.replace("#/library");
  if (a) {
    const t = d.library.find((x) => x.id === a);
    return t ? renderTopic(t) : renderNotFound();
  }
  const inTopics = new Set(d.library.flatMap((t) => t.videos));
  const loose = d.videos.filter((v) => !inTopics.has(v.id));
  set(main(), html`
    <div class="libhead"><h1>Library</h1>
      <p class="muted">Guides, manuals, films and hand-picked sites – sorted by what they are about.</p>
      <label class="libsearch"><span class="sr-only">Search the library</span>
        <input id="libq" type="search" placeholder="Search guides, PDFs, videos and links…" autocomplete="off"></label></div>
    <div id="libresults" hidden></div>
    <div id="libtopics">
      <div class="tgrid">${d.library.map((t) => html`<a class="card topic" href="#/library/${t.id}">
        ${topicIcon(t)}<h3>${t.title}</h3><p class="muted small">${t.text}</p>
        <span class="tcounts small">${topicCounts(t).join(" · ")}</span></a>`)}</div>
      ${loose.length ? libSection("collection", "Videos from the collection", loose.length, html`<div class="vgrid">${loose.map(videoCard)}</div>`) : ""}
    </div>
  `);
  bindProse();
  const q = $("#libq");
  q.addEventListener("input", () => renderLibSearch(q.value));
}

function renderTopic(t, focus) {
  const d = state.data;
  const vids = t.videos.map((id) => d.videos.find((v) => v.id === id)).filter(Boolean);
  const docs = (t.documents || []).map((id) => d.documents.find((x) => x.id === id)).filter(Boolean);
  set(main(), html`
    <div class="crumbs"><a href="#/library">Library</a><span>›</span><span>${t.title}</span></div>
    <div class="topichead">${topicIcon(t)}<div><h1>${t.title}</h1><p class="muted">${t.text}</p></div></div>
    <nav class="tpills" aria-label="Library topics">
      ${d.library.map((x) => html`<a href="#/library/${x.id}" aria-current="${x.id === t.id ? "page" : "false"}">${x.title}</a>`)}
    </nav>
    ${libSection("guides", "Guides", t.guides.length, html`<div class="kgrid">${t.guides.map(guideCard)}</div>`)}
    ${libSection("interactive", "Interactive", (t.interactive || []).length, html`<div class="projects">
      ${(t.interactive || []).map((p) => html`<a class="card proj" href="${p.url}" target="_blank" rel="noopener"><span class="pill pill-gold">Interactive</span><h3>${p.title} ↗</h3><p class="muted small">${p.text}</p><span class="small muted">${hostOf(p.url)}</span></a>`)}</div>`)}
    ${libSection("videos", "Videos", vids.length, html`<div class="vgrid">${vids.map(videoCard)}</div>`)}
    ${libSection("documents", "Documents", docs.length, html`<div class="doclist">${docs.map((x) => docRow(x, x.id === focus))}</div>`)}
    ${libSection("tips", "Tips", (t.tips || []).length, (t.tips || []).map((x) => html`<div class="card tip"><h3>⚠ ${x.title}</h3><p class="muted small">${x.text}</p>${x.steps ? html`<ol class="small">${x.steps.map((s) => html`<li>${s}</li>`)}</ol>` : ""}</div>`))}
    ${libSection("links", "Links", (t.links || []).length, html`<div class="lrows">${(t.links || []).map(linkRow)}</div>`)}
    ${t.hunt ? huntSection(d.hunt) : ""}
  `);
  bindProse();
  if (t.hunt && OWNER()) loadHunt();
  const target = focus ? document.getElementById(`doc-${focus}`) : null;
  if (target) requestAnimationFrame(() => target.scrollIntoView({ block: "center" }));
}

// ------------------------------------------------------------------ DBA-jagt (specs/009)
// Resultatet er genereret af agenten ud fra fremmede annoncer: alt går gennem html`` og links er valideret til www.dba.dk.
const kr = (n) => (n == null ? "–" : `${Number(n).toLocaleString("da-DK")} kr.`);

function huntRow(c) {
  const m = c.market;
  return html`<article class="hrow">
    <div class="hrank" title="Estimated rank in the collection"><b>#${c.rank}</b><span>${c.score.toFixed(1)}</span></div>
    <div class="hbody">
      <a class="htitle" href="${c.url}" target="_blank" rel="noopener">${c.title} ↗</a>
      <div class="hmeta small"><span title="History · Rarity · Quality">H${c.h} · S${c.s} · K${c.k}</span><span class="muted">${c.confidence} confidence</span>
        ${c.new ? html`<span class="pill pill-gold">New</span>` : ""}${c.duplicate ? html`<span class="pill">Duplicate</span>` : ""}
        ${c.price_drop ? html`<span class="pill pill-ok">Price −${kr(c.price_drop)}</span>` : ""}</div>
      ${c.why ? html`<p class="small muted">${c.why}</p>` : ""}
      ${(c.flags || []).length ? html`<ul class="hflags small">${c.flags.map((f) => html`<li>${f}</li>`)}</ul>` : ""}
    </div>
    <div class="hprice"><b>${kr(c.price)}</b>${m && m.median != null ? html`<span class="small muted">DBA median <span class="nw">${kr(m.median)}</span>${m.n > 1 ? html`<br><span class="nw">${Number(m.low).toLocaleString("da-DK")}–${kr(m.high)}</span> · ${m.n} ads` : ""}</span>` : ""}</div>
  </article>`;
}

function huntSection(h) {
  const repo = state.data.site.repo;
  const cands = h?.candidates || [];
  return html`<section class="libsec hunt" id="sec-hunt">
    <div class="section-title"><h2>DBA hunt</h2>${h ? html`<span class="muted small">${h.date}</span>` : ""}</div>
    <div class="card card-pad hunthead">
      <p class="muted small">Claude searches DBA.dk for watches that would make the collection's top 50 by Claude's rating – same method: history, rarity and quality.</p>
      ${h ? html`<p class="small">Last hunt <b>${h.date}</b>${h.focus ? html` · focus “${h.focus}”` : ""}${h.max_price ? html` · max ${kr(h.max_price)}` : ""}
          · threshold <b>${h.threshold.score.toFixed(1)}</b> (#50 ${h.threshold.watch}) · ${plural(h.searches, "search", "searches")} · ${h.seen} ads seen, ${h.opened} opened
          ${h.report && repo ? html` · <a href="https://github.com/${repo}/blob/main/${h.report}" target="_blank" rel="noopener">Full report ↗</a>` : ""}</p>`
        : html`<p class="small">No hunt has been run yet.</p>`}
      <div id="huntctl"></div>
    </div>
    ${h ? html`<div class="section-title sub"><h3>Would make the top 50</h3><span class="muted small">${cands.length}</span></div>
      ${cands.length ? html`<div class="hlist">${cands.map(huntRow)}</div>` : html`<p class="muted">Nothing above the threshold this time.</p>`}
      ${(h.close || []).length ? html`<div class="section-title sub"><h3>Close</h3><span class="muted small">within 5 points</span></div>
        <div class="lrows">${h.close.map((c) => html`<a class="lrow" href="${c.url}" target="_blank" rel="noopener"><b>${c.title} ↗</b>
          <span class="small muted">${c.score.toFixed(1)} · ${kr(c.price)}${c.note ? ` · ${c.note}` : ""}</span></a>`)}</div>` : ""}
      ${h.rejected ? html`<p class="small muted hrej">${h.rejected}</p>` : ""}` : ""}
  </section>`;
}

async function loadHunt() {
  const el = $("#huntctl");
  const [add, hunt] = await Promise.all([loadAdd(), import(`./hunt.js?v=${BUILD}`)]);
  if (el.isConnected) hunt.renderHuntControls({ ...editorCtx(), add }, el);
}

function renderArchive() {
  const d = state.data;
  const pages = d.pages.filter((p) => p.kind === "watch" && !p.watch)
    .sort((a, b) => (a.specs.brand || "").localeCompare(b.specs.brand || "") || a.title.localeCompare(b.title));
  set(main(), html`
    <div style="margin-bottom:18px"><h1>Archive</h1><p class="muted" style="margin-top:6px">${pages.length} watches previously in the collection – sold, traded or gifted, but not forgotten.</p></div>
    <div class="card"><div class="wgrid">${pages.map(pageCard)}</div></div>
  `);
}

function renderAbout() {
  set(main(), html`<article class="article prose" style="margin-top:0">
    <h1>About this site</h1>
    <p>${state.data.site.intro}</p>
    <p>The site was rebuilt in 2026 from WordPress into a fast, static site. All content – the collection, every write-up and every photo – lives as plain data (YAML and Markdown) in a GitHub repository, and the site is rebuilt and published automatically on every change.</p>
    <p>Tip: press <kbd>⌘K</kbd> / <kbd>Ctrl K</kbd> anywhere to search, and use <kbd>←</kbd> <kbd>→</kbd> to step through watches. The owner can press <kbd>E</kbd> to edit the watch on screen.</p>
  </article>`);
}

function renderNotFound() {
  set(main(), html`<div class="card empty"><h2>This page has stopped</h2><p class="muted">We couldn't find it. <a href="#/">Back to the collection</a> or press <kbd>⌘K</kbd> to search.</p></div>`);
}

// ------------------------------------------------------------------ overlays
function openOverlay(content, cls = "") {
  closeOverlay();
  const o = document.createElement("div");
  o.className = "overlay " + cls;
  o.setAttribute("role", "dialog");
  o.setAttribute("aria-modal", "true");
  o.innerHTML = fmt(content);
  o.addEventListener("click", (e) => { if (e.target === o || e.target.closest("[data-close]")) closeOverlay(); });
  $("#overlay-root").append(o);
  openOverlay.prevFocus = document.activeElement;
  document.body.style.overflow = "hidden";
  return o;
}
function closeOverlay() {
  const o = $("#overlay-root .overlay");
  if (!o || o.dataset.locked) return; // fx mens et nyt ur gemmes (specs/004)
  o.remove();
  document.body.style.overflow = "";
  openOverlay.prevFocus?.focus?.();
}

function openLightbox(imgs, start, alt, onChange) {
  let n = start;
  const o = openOverlay(html`<figure><img src="${imgs[n]}" alt="${alt}"><figcaption>${n + 1} / ${imgs.length}</figcaption></figure>
    <button class="lb-btn lb-close" data-close aria-label="Close">✕</button>
    ${imgs.length > 1 ? html`<button class="lb-btn lb-prev" aria-label="Previous image">‹</button><button class="lb-btn lb-next" aria-label="Next image">›</button>` : ""}`, "lightbox");
  const go = (d) => {
    n = (n + d + imgs.length) % imgs.length;
    $("img", o).src = imgs[n];
    $("figcaption", o).textContent = `${n + 1} / ${imgs.length}`;
    onChange?.(n);
  };
  $(".lb-prev", o)?.addEventListener("click", () => go(-1));
  $(".lb-next", o)?.addEventListener("click", () => go(1));
  o.dataset.kind = "lightbox";
  o._go = go;
  $(".lb-close", o).focus();
}

function openPdf(url, name) {
  const o = openOverlay(html`<div class="pdfview"><div class="card-head"><strong>${name || "Document"}</strong><span class="spacer"></span>
    <a class="btn btn-sm" href="${url}" target="_blank" rel="noopener">Open in new tab</a><button class="btn btn-sm btn-ghost" data-close>Close</button></div>
    <iframe src="${url}" title="${name || "PDF"}"></iframe></div>`);
  o.style.placeItems = "center";
}

// ------------------------------------------------------------------ kommandopalette
function searchItems() {
  if (searchItems.cache) return searchItems.cache;
  const d = state.data;
  const items = [];
  for (const w of d.watches) items.push({ kind: "Watch", t: title(w), s: `${w.year} · ${w.caliber} · ${w.type}`, href: `#/w/${w.id}`, img: thumb(w),
    hay: norm([w.brand, w.model, w.year, w.caliber, w.type, ...(w.notes || [])].join(" ")), boost: 3 - RANK[w.rating] * 0.5 });
  for (const b of d.brands) items.push({ kind: "Brand", t: b, s: plural(d.watches.filter((w) => w.brand === b).length, "watch", "watches"), href: `#/?brand=${encodeURIComponent(b)}`, icon: "◎", hay: norm(b), boost: 4 });
  for (const p of d.pages) {
    if (p.watch) continue;
    items.push(p.kind === "watch"
      ? { kind: "Archive", t: p.title, s: [p.specs.year, p.specs.caliber].filter(Boolean).join(" · "), href: `#/p/${p.slug}`, img: p.thumb, hay: norm(`${p.title} ${p.specs.caliber || ""} ${p.specs.year || ""}`), boost: 0 }
      : { kind: "Guide", t: p.title, s: p.excerpt, href: `#/p/${p.slug}`, icon: "¶", hay: norm(`${p.title} ${p.excerpt}`), boost: 2 });
  }
  for (const x of d.documents) items.push({ kind: "Document", t: x.title, s: [x.brand, fmtSize(x.size)].filter(Boolean).join(" · "), href: `#/library/doc/${x.id}`, icon: "▤",
    hay: norm(`${x.title} ${x.brand || ""} ${x.author || ""} pdf manual`), boost: 2 });
  for (const v of d.videos) items.push({ kind: "Video", t: v.title, s: v.pages.map((p) => p.title).join(", "), href: `#/p/${v.pages[0].slug}`, icon: "▶",
    hay: norm(`${v.title} ${v.caption} video`), boost: 1 });
  const cals = new Map();
  for (const w of d.watches) { const k = w.caliber; cals.set(k, (cals.get(k) || 0) + 1); }
  for (const [c, n] of cals) items.push({ kind: "Caliber", t: c, s: plural(n, "watch", "watches"), href: `#/?q=${encodeURIComponent(c)}`, icon: "⚙", hay: norm(c), boost: 1 });
  for (const [h, t] of [["#/timeline", "Timeline"], ["#/brands", "Brands"], ["#/library", "Library"], ["#/archive", "Archive"], ["#/?rating=%2BA", "Masterpieces (+A)"], ["#/add", "Add a watch"]])
    items.push({ kind: "Go to", t, s: "", href: h, icon: "→", hay: norm(t), boost: 5 });
  for (const t of d.library) items.push({ kind: "Library", t: t.title, s: t.text, href: `#/library/${t.id}`, icon: "§", hay: norm(`${t.title} ${t.text} library`), boost: 4 });
  return (searchItems.cache = items);
}

function runSearch(q) {
  const toks = norm(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return searchItems().filter((i) => i.kind === "Go to").concat(searchItems().filter((i) => i.kind === "Watch" && i.boost >= 3).slice(0, 6));
  const out = [];
  for (const it of searchItems()) {
    if (!toks.every((t) => it.hay.includes(t))) continue;
    const tt = norm(it.t);
    const score = it.boost + (tt.startsWith(toks[0]) ? 6 : 0) + (tt.includes(toks.join(" ")) ? 3 : 0) - tt.length / 60;
    out.push([score, it]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 40).map(([, it]) => it);
}

function openPalette() {
  const o = openOverlay(html`<div class="palette" role="combobox" aria-expanded="true" aria-haspopup="listbox">
    <input type="text" placeholder="Search watches, brands, calibers, articles…" aria-label="Search" aria-controls="pal-list" autocomplete="off">
    <ul id="pal-list" role="listbox"></ul>
    <div class="hint"><span><kbd>↑</kbd> <kbd>↓</kbd> navigate</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div>
  </div>`);
  const input = $("input", o);
  const ul = $("ul", o);
  let sel = 0, res = [];
  const draw = () => {
    res = runSearch(input.value);
    sel = Math.min(sel, Math.max(res.length - 1, 0));
    let last = "";
    set(ul, res.length ? res.map((it, i) => {
      const g = it.kind !== last ? html`<li class="group" role="presentation">${it.kind}</li>` : "";
      last = it.kind;
      return html`${g}<li role="option" aria-selected="${i === sel}"><a href="${it.href}" data-i="${i}" aria-selected="${i === sel}">
        ${it.img ? img(it.img, "") : html`<span class="pic">${it.icon || "•"}</span>`}
        <span><div class="t">${it.t}</div>${it.s ? html`<div class="s">${it.s}</div>` : ""}</span><span class="k">${it.kind}</span></a></li>`;
    }) : html`<li class="group">No results</li>`);
    $(`a[data-i="${sel}"]`, ul)?.scrollIntoView({ block: "nearest" });
  };
  input.addEventListener("input", () => { sel = 0; draw(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { sel = Math.min(sel + 1, res.length - 1); draw(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
    else if (e.key === "Enter" && res[sel]) { e.preventDefault(); closeOverlay(); location.hash = res[sel].href; }
  });
  ul.addEventListener("click", (e) => { if (e.target.closest("a")) closeOverlay(); });
  draw();
  input.focus();
}

// ------------------------------------------------------------------ globale genveje
document.addEventListener("keydown", (e) => {
  const o = $("#overlay-root .overlay");
  if (e.key === "Escape" && o) { closeOverlay(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); o ? closeOverlay() : openPalette(); return; }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (o?._go && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { o._go(e.key === "ArrowLeft" ? -1 : 1); return; }
  if (o || typing) return;
  if (e.key === "/") { e.preventDefault(); openPalette(); return; }
  if (e.key.toLowerCase() === "e" && !e.metaKey && !e.ctrlKey && !$("#footedit").hidden) { location.hash = $("#footedit").getAttribute("href"); return; }
  if (location.hash.startsWith("#/w/") && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    const a = $$(".pager a")[e.key === "ArrowLeft" ? 0 : 1];
    if (a?.getAttribute("href")) location.hash = a.getAttribute("href");
  }
});

document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-action]");
  if (!a) return;
  if (a.dataset.action === "palette") openPalette();
  if (a.dataset.action === "install") installApp();
  if (a.dataset.action === "theme") {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("wo-theme", root.dataset.theme); } catch {}
  }
});
$(".navtoggle").addEventListener("click", (e) => {
  const nav = $("#mainnav");
  nav.classList.toggle("open");
  e.currentTarget.setAttribute("aria-expanded", nav.classList.contains("open"));
});

// ------------------------------------------------------------------ opdatering
// Gemt som app på iPad/iPhone genoptages siden fra hukommelsen og henter ikke en ny version selv.
// Når appen bliver synlig igen (og hvert 10. minut), hentes index.html uden cache; er buildet nyt, genindlæses
// med ny adresse, så Safaris cache ikke kan servere den gamle side. Aldrig midt i en formular (#/add, #/edit).
let lastCheck = 0;
async function checkForUpdate() {
  if (BUILD === "dev" || Date.now() - lastCheck < 30000 || /^#\/(add|edit)/.test(location.hash)) return;
  lastCheck = Date.now();
  try {
    const h = await (await fetch(`./?live=${Date.now()}`, { cache: "no-store" })).text();
    const v = h.match(/<meta name="build" content="([^"]+)"/)?.[1];
    if (v && v !== BUILD) location.replace(`${location.pathname}?b=${encodeURIComponent(v)}${location.hash}`);
  } catch { /* offline – prøv igen senere */ }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
window.addEventListener("pageshow", (e) => { if (e.persisted) checkForUpdate(); });
setInterval(checkForUpdate, 10 * 60 * 1000);

// Træk ned for at opdatere – kun som app på hjemmeskærmen, hvor iOS ikke selv tilbyder det.
// Aldrig i formularerne (#/add, #/edit), hvor ændringer ellers kunne gå tabt.
const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
if (standalone) {
  const PULL = 80;
  const ind = document.createElement("div");
  ind.className = "ptr";
  ind.setAttribute("aria-hidden", "true");
  ind.textContent = "↻";
  document.body.append(ind);
  let y0 = null, dy = 0;
  addEventListener("touchstart", (e) => {
    y0 = scrollY <= 0 && !document.querySelector(".overlay") && !/^#\/(add|edit)/.test(location.hash) ? e.touches[0].clientY : null;
    dy = 0;
  }, { passive: true });
  addEventListener("touchmove", (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    ind.style.transform = `translate(-50%, ${Math.min(dy, PULL * 1.4) - 50}px) rotate(${dy * 3}deg)`;
    ind.style.opacity = Math.min(1, dy / PULL);
    ind.classList.toggle("ready", dy >= PULL);
  }, { passive: true });
  addEventListener("touchend", () => {
    if (y0 !== null && dy >= PULL) {
      ind.classList.add("spin");
      location.replace(`${location.pathname}?r=${Date.now()}${location.hash}`); // ny adresse = ingen gammel cache
      return;
    }
    y0 = null; dy = 0; ind.style.opacity = 0; ind.style.transform = "";
    ind.classList.remove("ready");
  });
}

// ------------------------------------------------------------------ installér som app (specs/013)
// Chrome/Edge/Android: browserens egen dialog via beforeinstallprompt. iPhone/iPad: vejledning (Del → Føj til hjemmeskærm).
let installPrompt = null;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function canInstall() { return !standalone && (!!installPrompt || isIOS()); }
function showInstall() { for (const b of $$("[data-install]")) b.hidden = !canInstall(); }
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; showInstall(); });
addEventListener("appinstalled", () => { installPrompt = null; showInstall(); toast("Installed – find Watch Out on your home screen"); });
async function installApp() {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    showInstall();
    return;
  }
  toast(isIOS() ? "Tap Share (square with arrow) → “Add to Home Screen” → Add" : "Use the browser menu → “Install app” or “Add to home screen”");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => ($("#toast").className = "toast"), 7000);
}
if ("serviceWorker" in navigator && BUILD !== "dev") navigator.serviceWorker.register("sw.js").catch(() => {});

// ------------------------------------------------------------------ start
window.addEventListener("hashchange", () => { if (location.hash !== state.route) route(); });
loadData().then(() => { route(); checkForUpdate(); showInstall(); }).catch((e) => set(main(), html`<div class="card empty"><h2>Could not load the collection</h2><p class="muted">${e.message}</p></div>`));
