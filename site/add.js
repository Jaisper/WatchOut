// Watch Out – "Add a watch" (specs/004). Indlæses kun på #/add.
// Skriver direkte til repoet via GitHub API med ejerens fine-grained token (gemt lokalt på enheden).
// Ét commit pr. ur: billeder i media/, content/pages/<id>.md og en post i content/collection.yaml.

const TOKEN_KEY = "wo.gh.token";
const DRAFT_KEY = "wo.add.draft";
const MAX_PX = 1400;
const API = "https://api.github.com";

let ctx; // hjælpere fra app.js: html, raw, set, main, $, $$, state, toast, img, ratingBadge, typeChip
let photos = []; // [{ name, url (objectURL), blob }]
let draft;

export const hasToken = () => !!localStorage.getItem(TOKEN_KEY);

const EMPTY = () => ({ brand: "", model: "", year: "", caliber: "", type: "", rating: "", notes: "", details: "", links: [{ label: "", url: "" }], body: "" });

// ------------------------------------------------------------------ rene funktioner (data)
export function slugify(s) {
  return String(s).replace(/[æÆ]/g, "ae").replace(/[øØœŒ]/g, "oe").replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-");
}

export function uniqueId(base, taken) {
  let id = base || "watch";
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** "1971" → {1971, exact}; "1970's" / "1973-77" / "ca. 1960" → {år, approx}; ukendt → null */
export function yearSort(year) {
  const m = String(year).match(/(1[89]\d\d|20\d\d)/);
  if (!m) return { sort: null, approx: true };
  return { sort: Number(m[1]), approx: String(year).trim() !== m[1] };
}

const q = (s) => JSON.stringify(String(s)); // JSON-streng = gyldig YAML double-quoted scalar
const lines = (s) => String(s).split("\n").map((x) => x.trim()).filter(Boolean);
const cleanLinks = (d) => d.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })).filter((l) => l.url);

export function collectionEntry(d, id, image) {
  const ys = yearSort(d.year);
  const out = [`- id: ${id}`, `  brand: ${q(d.brand.trim())}`];
  if (d.model.trim()) out.push(`  model: ${q(d.model.trim())}`);
  const notes = lines(d.notes);
  if (notes.length) out.push("  notes:", ...notes.map((n) => `  - ${q(n)}`));
  out.push(`  year: ${q(d.year.trim())}`);
  if (ys.sort) out.push(`  year_sort: ${ys.sort}`);
  out.push(`  year_approx: ${ys.approx}`, `  caliber: ${q(d.caliber.trim())}`, `  type: ${q(d.type)}`,
    `  rating: ${q(d.rating)}`, "  top75: []", `  image: ${image}`, `  page: ${id}`);
  return out.join("\n") + "\n";
}

export function pageMarkdown(d, images) {
  const title = [d.brand.trim(), d.model.trim()].filter(Boolean).join(" ");
  const fm = ["---", `title: ${q(title)}`, "kind: watch", "specs:", `  brand: ${q(d.brand.trim())}`];
  if (d.model.trim()) fm.push(`  model: ${q(d.model.trim())}`);
  fm.push(`  year: ${q(d.year.trim())}`, `  caliber: ${q(d.caliber.trim())}`);
  const det = lines(d.details);
  if (det.length) fm.push(`  details: ${q(det.join(" · "))}`);
  const links = cleanLinks(d);
  if (links.length) fm.push("links:", ...links.flatMap((l) => [`- label: ${q(l.label || hostOf(l.url))}`, `  url: ${q(l.url)}`]));
  fm.push("images:", ...images.map((i) => `- ${i}`), "---", "");
  return fm.join("\n") + "\n" + (d.body.trim() ? d.body.trim() + "\n" : "");
}

/** Indsæt posten i collection.yaml i alfabetisk orden efter brand og år (samme orden som /add-watch). */
export function insertEntry(yamlText, entry, brand, ys) {
  const L = yamlText.replace(/\n*$/, "\n").split("\n");
  const key = (b, y) => [b, y ?? 9999];
  const cmp = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);
  const mine = key(brand.trim(), ys);
  const starts = L.map((l, i) => (l.startsWith("- id:") ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < starts.length; k++) {
    const block = L.slice(starts[k], starts[k + 1] ?? L.length);
    const b = (block.find((l) => l.startsWith("  brand:")) || "").replace(/^  brand:\s*/, "").replace(/^(['"])(.*)\1$/, "$2");
    const y = Number((block.find((l) => l.startsWith("  year_sort:")) || "").replace(/^  year_sort:\s*/, "")) || null;
    if (cmp(mine, key(b, y)) < 0) {
      L.splice(starts[k], 0, ...entry.replace(/\n$/, "").split("\n"));
      return L.join("\n");
    }
  }
  return L.join("\n").replace(/\n*$/, "\n") + entry;
}

export function problems(d, nPhotos, types, ratings) {
  const p = [];
  if (!nPhotos) p.push(["photo", "Add at least one photo"]);
  if (!d.brand.trim()) p.push(["brand", "Brand"]);
  if (!d.year.trim()) p.push(["year", "Year"]);
  if (!d.caliber.trim()) p.push(["caliber", "Caliber"]);
  if (!types.includes(d.type)) p.push(["type", "Movement type"]);
  if (!ratings.includes(d.rating)) p.push(["rating", "Rating"]);
  d.links.forEach((l, i) => { if (l.url.trim() && !/^https?:\/\/\S+$/.test(l.url.trim())) p.push([`link${i}`, `Link ${i + 1} must start with https://`]); });
  return p;
}

function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } }

/** Minimal, sikker Markdown-forhåndsvisning (alt escapes først). Det rigtige render sker i buildet. */
function previewMd(md) {
  const e = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inline = (s) => e(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return md.trim().split(/\n\s*\n/).map((b) => {
    const h = b.match(/^(#{1,6})\s+(.*)$/);
    if (h) return `<h${Math.max(h[1].length, 2)}>${inline(h[2])}</h${Math.max(h[1].length, 2)}>`;
    if (/^[-*] /m.test(b) && b.split("\n").every((l) => /^[-*] /.test(l))) return `<ul>${b.split("\n").map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`;
    return `<p>${inline(b).replace(/\n/g, "<br>")}</p>`;
  }).join("");
}

// ------------------------------------------------------------------ billeder
async function resize(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(1, MAX_PX / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  // Canvas → JPEG tager ingen EXIF med: GPS og kameradata forsvinder.
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not read image"))), "image/jpeg", 0.8));
}

const b64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.readAsDataURL(blob); });

// ------------------------------------------------------------------ GitHub
async function gh(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}`, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) },
  });
  if (!res.ok) {
    const msg = (await res.json().catch(() => ({}))).message || res.statusText;
    const err = new Error(res.status === 401 ? "GitHub rejected the token – connect again." : res.status === 403 || res.status === 404
      ? "The token can't write to the repository. Check that it has Contents: Read and write on this repository." : `GitHub: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return opts.raw ? res.text() : res.json();
}

async function verifyToken(token, repo) {
  const res = await fetch(`${API}/repos/${repo}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" } });
  if (res.status === 401) throw new Error("That token isn't valid.");
  if (!res.ok) throw new Error("The token can't see the repository. Choose “Only select repositories” → " + repo.split("/")[1] + ".");
  const r = await res.json();
  if (!r.permissions?.push) throw new Error("The token can read but not write. Set Contents to “Read and write”.");
  return r;
}

async function commitWatch(repo, files, message, onStep) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = await gh(`/repos/${repo}/git/ref/heads/main`);
    const head = ref.object.sha;
    const base = await gh(`/repos/${repo}/git/commits/${head}`);
    const coll = await gh(`/repos/${repo}/contents/content/collection.yaml?ref=${head}`, { raw: true, headers: { Accept: "application/vnd.github.raw+json" } });
    onStep(1);
    const tree = [];
    for (const f of files.binary) {
      const blob = await gh(`/repos/${repo}/git/blobs`, { method: "POST", body: JSON.stringify({ content: await b64(f.blob), encoding: "base64" }) });
      tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
    }
    for (const f of [...files.text, { path: "content/collection.yaml", content: files.collection(coll) }]) {
      tree.push({ path: f.path, mode: "100644", type: "blob", content: f.content });
    }
    onStep(2);
    const t = await gh(`/repos/${repo}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: base.tree.sha, tree }) });
    const c = await gh(`/repos/${repo}/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: t.sha, parents: [head] }) });
    try {
      await gh(`/repos/${repo}/git/refs/heads/main`, { method: "PATCH", body: JSON.stringify({ sha: c.sha }) });
      return c;
    } catch (e) {
      if (e.status !== 422 || attempt === 2) throw e; // main flyttede sig undervejs – prøv igen ovenpå
    }
  }
}

async function waitLive(id, onTick) {
  const t0 = Date.now();
  while (Date.now() - t0 < 8 * 60 * 1000) {
    await new Promise((r) => setTimeout(r, 10000));
    onTick(Math.round((Date.now() - t0) / 1000));
    try {
      const d = await (await fetch(`data/index.json?live=${Date.now()}`, { cache: "no-store" })).json();
      if (d.watches.some((w) => w.id === id)) return true;
    } catch { /* bygger stadig */ }
  }
  return false;
}

// ------------------------------------------------------------------ visning
function saveDraft() { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }

export function renderAdd(helpers) {
  ctx = helpers;
  const { html, set, main } = ctx;
  draft = { ...EMPTY(), ...JSON.parse(localStorage.getItem(DRAFT_KEY) || "null") };
  if (!draft.links?.length) draft.links = [{ label: "", url: "" }];
  const d = ctx.state.data;
  const calibers = [...new Set(d.watches.map((w) => w.caliber))].sort();
  const RT = d.rating_legend;

  set(main(), html`
    <div class="crumbs"><a href="#/">Collection</a><span>›</span><span>Add a watch</span></div>
    <div class="addhead"><div><h1>Add a watch</h1><p class="muted" style="margin-top:6px">Photo, the basics and your story – it goes straight into the collection.</p></div>
      <span class="spacer"></span><div id="ghstatus"></div></div>
    <div class="addgrid">
      <form class="addform" id="addform" novalidate autocomplete="off">
        <section class="card fsec">
          <h2><span class="stepn">1</span>Photos</h2>
          <label class="drop" id="drop" tabindex="-1">
            <input type="file" id="files" accept="image/*" multiple>
            <svg class="drop-ic" aria-hidden="true" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
            <strong>Take or choose photos</strong>
            <span class="muted small">or drop them here · first photo is the main one</span>
          </label>
          <div class="phlist" id="phlist"></div>
          <p class="muted small">Resized to ${MAX_PX} px in your browser – location and camera data are removed.</p>
        </section>

        <section class="card fsec">
          <h2><span class="stepn">2</span>The basics</h2>
          <div class="frow">
            <label class="field"><span>Brand <b class="req">*</b></span><input name="brand" list="dl-brands" placeholder="Seiko" required></label>
            <label class="field"><span>Model</span><input name="model" placeholder="5 Sports SKX007"></label>
          </div>
          <div class="frow">
            <label class="field"><span>Year <b class="req">*</b></span><input name="year" placeholder="1971, 1970's, 1973-77" required><small class="hint" id="yearhint"></small></label>
            <label class="field"><span>Caliber <b class="req">*</b></span><input name="caliber" list="dl-cals" placeholder="Cal 7S26" required></label>
          </div>
          <fieldset class="field"><legend>Movement <b class="req">*</b></legend>
            <div class="choice" id="types">${d.types.map((t) => html`<label class="ch ${`t-${t.replace(/[\s-]/g, "")}`}"><input type="radio" name="type" value="${t}"><span>${t}</span></label>`)}</div>
          </fieldset>
          <fieldset class="field"><legend>Rating <b class="req">*</b></legend>
            <div class="ratings">${d.ratings.map((r) => html`<label class="rt"><input type="radio" name="rating" value="${r}">${ctx.ratingBadge(r)}<span class="small">${RT[r]}</span></label>`)}</div>
          </fieldset>
          <datalist id="dl-brands">${d.brands.map((b) => html`<option value="${b}">`)}</datalist>
          <datalist id="dl-cals">${calibers.map((c) => html`<option value="${c}">`)}</datalist>
        </section>

        <section class="card fsec">
          <h2><span class="stepn">3</span>Details</h2>
          <label class="field"><span>Short notes <em class="muted">– shown on the card, one per line</em></span><textarea name="notes" rows="2" placeholder="Rotating inside bezel"></textarea></label>
          <label class="field"><span>Specifications <em class="muted">– one per line</em></span><textarea name="details" rows="3" placeholder="Size 38/12/20 (w/h/lug mm)&#10;Org box and papers"></textarea></label>
          <div class="field"><span>Links & references</span><div id="links"></div>
            <button type="button" class="btn btn-sm btn-ghost" id="addlink">+ Add link</button></div>
        </section>

        <section class="card fsec">
          <h2><span class="stepn">4</span>The story</h2>
          <div class="seg mdtabs" role="tablist"><button type="button" role="tab" data-md="write" aria-pressed="true">Write</button><button type="button" role="tab" data-md="preview" aria-pressed="false">Preview</button></div>
          <textarea name="body" id="body" rows="10" placeholder="How you found it, what makes it special…&#10;&#10;## Heading   **bold**   [link](https://…)   - list"></textarea>
          <div class="prose mdprev" id="mdprev" hidden></div>
        </section>
      </form>

      <aside class="addside">
        <div class="card sticky">
          <div class="card-head"><h3>Preview</h3><span class="spacer"></span><button type="button" class="btn btn-sm btn-ghost" id="reset">Clear</button></div>
          <div class="pv" id="pv"></div>
          <div class="checklist" id="check"></div>
          <div class="pubbar"><button type="button" class="btn btn-primary btn-lg" id="publish">Publish watch</button></div>
        </div>
      </aside>
    </div>
  `);

  const form = ctx.$("#addform");
  for (const [k, v] of Object.entries(draft)) {
    if (k === "type" || k === "rating") { const r = form.querySelector(`input[name="${k}"][value="${CSS.escape(v)}"]`); if (r) r.checked = true; }
    else if (form.elements[k] && typeof v === "string") form.elements[k].value = v;
  }
  drawLinks(); drawPhotos(); update();

  form.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.link != null) draft.links[t.dataset.link][t.dataset.k] = t.value;
    else if (t.name && t.name in draft) draft[t.name] = t.value;
    saveDraft(); update();
  });
  ctx.$("#addlink").addEventListener("click", () => { draft.links.push({ label: "", url: "" }); saveDraft(); drawLinks(); ctx.$(`#links [data-link="${draft.links.length - 1}"]`).focus(); });
  ctx.$("#links").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rmlink]"); if (!b) return;
    draft.links.splice(Number(b.dataset.rmlink), 1);
    if (!draft.links.length) draft.links.push({ label: "", url: "" });
    saveDraft(); drawLinks(); update();
  });
  ctx.$$(".mdtabs button").forEach((b) => b.addEventListener("click", () => {
    const pv = b.dataset.md === "preview";
    ctx.$$(".mdtabs button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    ctx.$("#body").hidden = pv; ctx.$("#mdprev").hidden = !pv;
    if (pv) ctx.$("#mdprev").innerHTML = previewMd(draft.body) || '<p class="muted">Nothing written yet.</p>';
  }));

  const input = ctx.$("#files");
  input.addEventListener("change", () => { addFiles(input.files); input.value = ""; });
  const drop = ctx.$("#drop");
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("over")));
  drop.addEventListener("drop", (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });
  ctx.$("#phlist").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.act === "rm") { URL.revokeObjectURL(photos[i].url); photos.splice(i, 1); }
    if (b.dataset.act === "main") photos.unshift(...photos.splice(i, 1));
    drawPhotos(); update();
  });

  ctx.$("#reset").addEventListener("click", () => {
    if (!confirm("Clear the form and photos?")) return;
    localStorage.removeItem(DRAFT_KEY); photos.forEach((p) => URL.revokeObjectURL(p.url)); photos = [];
    renderAdd(ctx);
  });
  ctx.$("#publish").addEventListener("click", publish);
  drawStatus();
}

async function addFiles(list) {
  const files = [...list].filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;
  ctx.$("#drop").classList.add("busy");
  for (const f of files) {
    try {
      const blob = await resize(f);
      photos.push({ name: f.name, blob, url: URL.createObjectURL(blob) });
    } catch { ctx.toast(`Couldn't read ${f.name}`); }
    drawPhotos();
  }
  ctx.$("#drop").classList.remove("busy");
  update();
}

function drawPhotos() {
  const { html, set } = ctx;
  set(ctx.$("#phlist"), photos.map((p, i) => html`<figure class="ph ${i === 0 ? "main" : ""}">
    <img src="${p.url}" alt="Photo ${i + 1}">
    ${i === 0 ? html`<span class="tag">Main</span>` : html`<button type="button" class="mk" data-act="main" data-i="${i}" title="Make main photo">★</button>`}
    <button type="button" class="rm" data-act="rm" data-i="${i}" aria-label="Remove photo ${i + 1}">×</button>
    <figcaption>${Math.round(p.blob.size / 1024)} KB</figcaption></figure>`));
}

function drawLinks() {
  const { html, set } = ctx;
  set(ctx.$("#links"), draft.links.map((l, i) => html`<div class="linkrow">
    <input data-link="${i}" data-k="label" value="${l.label}" placeholder="Label (e.g. Cal 7S26 on ranfft)" aria-label="Link ${i + 1} label">
    <input data-link="${i}" data-k="url" value="${l.url}" type="url" inputmode="url" placeholder="https://…" aria-label="Link ${i + 1} address">
    <button type="button" class="btn btn-sm btn-ghost" data-rmlink="${i}" aria-label="Remove link ${i + 1}">×</button></div>`));
}

function currentId() {
  const d = ctx.state.data;
  const taken = new Set([...d.watches.map((w) => w.id), ...d.pages.map((p) => p.slug), ...Object.keys(d.redirects || {})]);
  return uniqueId(slugify([draft.brand, draft.model || draft.year].join(" ")), taken);
}

function update() {
  const { html, set } = ctx;
  const d = ctx.state.data;
  const ys = yearSort(draft.year);
  ctx.$("#yearhint").textContent = draft.year.trim() ? (ys.sort ? `Sorted as ${ys.sort}${ys.approx ? " (approx.)" : ""}` : "No year found – sorted last") : "";
  const w = { brand: draft.brand.trim() || "Brand", model: draft.model.trim(), year: draft.year.trim() || "Year", caliber: draft.caliber.trim() || "Caliber",
    rating: d.ratings.includes(draft.rating) ? draft.rating : null, type: draft.type, notes: lines(draft.notes) };
  set(ctx.$("#pv"), html`<div class="wcard pvcard">
    <div class="ph">${photos[0] ? html`<img src="${photos[0].url}" alt="">` : html`<span class="pvempty">No photo yet</span>`}</div>
    ${w.rating ? ctx.ratingBadge(w.rating) : ""}
    <div class="bd"><span class="b">${w.brand}</span><span class="m">${w.model || w.caliber}</span><span class="s">${w.year} · ${w.caliber}</span>
      ${w.type ? html`<span class="row">${ctx.typeChip(w.type)}</span>` : ""}</div></div>
    ${draft.brand.trim() ? html`<p class="muted small pvpath">Address: <code>#/w/${currentId()}</code></p>` : ""}`);
  const probs = problems(draft, photos.length, d.types, d.ratings);
  const req = ["photo", "brand", "year", "caliber", "type", "rating"];
  const labels = { photo: "Photo", brand: "Brand", year: "Year", caliber: "Caliber", type: "Movement type", rating: "Rating" };
  const missing = new Set(probs.map(([k]) => k));
  set(ctx.$("#check"), html`<ul>${req.map((k) => html`<li class="${missing.has(k) ? "" : "ok"}">${labels[k]}</li>`)}
    ${probs.filter(([k]) => k.startsWith("link")).map(([, m]) => html`<li class="bad">${m}</li>`)}</ul>`);
  const btn = ctx.$("#publish");
  btn.disabled = probs.length > 0;
  btn.textContent = probs.length ? `Publish watch · ${probs.length} missing` : "Publish watch";
}

function drawStatus() {
  const { html, set } = ctx;
  const el = ctx.$("#ghstatus");
  if (!el) return;
  set(el, hasToken()
    ? html`<span class="pill pill-ok">● Connected to GitHub</span> <button type="button" class="btn btn-sm btn-ghost" id="forget">Disconnect</button>`
    : html`<button type="button" class="btn btn-sm" id="connect">Connect to GitHub</button>`);
  ctx.$("#forget")?.addEventListener("click", () => { if (confirm("Remove the GitHub token from this device?")) { localStorage.removeItem(TOKEN_KEY); drawStatus(); } });
  ctx.$("#connect")?.addEventListener("click", () => connect());
}

function connect(then) {
  const { html } = ctx;
  const repo = ctx.state.data.site.repo;
  const o = ctx.openOverlay(html`<div class="card connect" role="dialog" aria-labelledby="cn-t">
    <div class="card-head"><h3 id="cn-t">Connect this device to GitHub</h3><span class="spacer"></span><button class="btn btn-sm btn-ghost" data-close aria-label="Close">×</button></div>
    <div class="card-pad">
      <p class="muted small">New watches are saved straight into the site's repository. This needs a personal token – once per device. Only the owner of <b>${repo}</b> can make one.</p>
      <ol class="steps">
        <li><a class="btn btn-sm" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Create a token on GitHub ↗</a></li>
        <li>Name it e.g. <i>Watch Out – phone</i>. <b>Repository access:</b> Only select repositories → <b>${repo.split("/")[1]}</b>.</li>
        <li><b>Permissions → Repository → Contents:</b> Read and write. Generate and copy the token.</li>
        <li><label class="field"><span>Paste the token here</span><input id="tok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label></li>
      </ol>
      <p class="err small" id="tokerr" role="alert"></p>
      <div class="row"><span class="muted small">Stored only in this browser. Remove it any time with “Disconnect”.</span><span class="spacer"></span>
        <button class="btn btn-primary" id="tokgo">Connect</button></div>
    </div></div>`);
  const tok = ctx.$("#tok", o);
  tok.focus();
  const go = async () => {
    const b = ctx.$("#tokgo", o); b.disabled = true; b.textContent = "Checking…";
    try {
      await verifyToken(tok.value.trim(), repo);
      localStorage.setItem(TOKEN_KEY, tok.value.trim());
      ctx.closeOverlay(); drawStatus(); ctx.toast("Connected to GitHub");
      then?.();
    } catch (e) { ctx.$("#tokerr", o).textContent = e.message; b.disabled = false; b.textContent = "Connect"; }
  };
  ctx.$("#tokgo", o).addEventListener("click", go);
  tok.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
}

async function publish() {
  if (!hasToken()) return connect(publish);
  const { html, set } = ctx;
  const d = ctx.state.data;
  const repo = d.site.repo;
  const id = currentId();
  const now = new Date();
  const dir = `media/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}`;
  const imgs = photos.map((_, i) => `${dir}/${id}-${i + 1}.jpg`);
  const ys = yearSort(draft.year);
  const title = [draft.brand.trim(), draft.model.trim()].filter(Boolean).join(" ");
  const files = {
    binary: photos.map((p, i) => ({ path: imgs[i], blob: p.blob })),
    text: [{ path: `content/pages/${id}.md`, content: pageMarkdown(draft, imgs) }],
    collection: (text) => insertEntry(text, collectionEntry(draft, id, imgs[0]), draft.brand, ys.sort),
  };
  const steps = ["Reading the collection", "Uploading photos", "Saving to GitHub", "Building the site", "Live"];
  const o = ctx.openOverlay(html`<div class="card publishing" role="dialog" aria-live="polite">
    <div class="card-pad"><h3>Publishing ${title}</h3>
      <ol class="pubsteps">${steps.map((s, i) => html`<li data-s="${i}">${s}</li>`)}</ol>
      <p class="muted small" id="pubmsg"></p><div class="row" id="pubact"></div></div></div>`);
  o.dataset.locked = "1";
  const step = (n) => ctx.$$(".pubsteps li", o).forEach((li) => { const s = Number(li.dataset.s); li.className = s < n ? "done" : s === n ? "now" : ""; });
  step(0);
  try {
    await commitWatch(repo, files, `Nyt ur: ${title} (tilføjet via sitet)`, (n) => step(n));
    step(3);
    delete o.dataset.locked; // gemt – nu må vinduet gerne lukkes, mens sitet bygger
    localStorage.removeItem(DRAFT_KEY);
    const live = await waitLive(id, (s) => { ctx.$("#pubmsg", o).textContent = `GitHub is building the site… ${s} s (usually 2–3 minutes). You can close this – it will appear by itself.`; });
    if (live) {
      step(5);
      ctx.$("#pubmsg", o).textContent = `${title} is now in the collection.`;
      set(ctx.$("#pubact", o), html`<a class="btn btn-primary" href="#/w/${id}" id="view">View the watch</a><a class="btn" href="#/add" id="another">Add another</a>`);
      // Hent de nye data: skift adresse og genindlæs.
      ctx.$("#view", o).addEventListener("click", (e) => { e.preventDefault(); location.hash = `#/w/${id}`; location.reload(); });
    } else {
      ctx.$("#pubmsg", o).textContent = "Saved to GitHub, but the build is taking longer than usual.";
      set(ctx.$("#pubact", o), html`<a class="btn" href="https://github.com/${repo}/actions" target="_blank" rel="noopener">See the build on GitHub ↗</a>`);
    }
    photos = [];
    ctx.$("#another", o)?.addEventListener("click", () => { ctx.closeOverlay(); renderAdd(ctx); });
  } catch (e) {
    delete o.dataset.locked;
    ctx.$("#pubmsg", o).textContent = e.message + " Nothing was changed – your draft is kept.";
    ctx.$$(".pubsteps li.now", o).forEach((li) => (li.className = "fail"));
    set(ctx.$("#pubact", o), html`<button class="btn" data-close>Back to the form</button>`);
    if (e.status === 401) { localStorage.removeItem(TOKEN_KEY); drawStatus(); }
  }
}
