// Watch Out – tilføj og redigér ure fra sitet (specs/004 + 005). Indlæses kun på #/add og #/edit/<slug>.
// Skriver direkte til repoet via GitHub API med ejerens fine-grained token (gemt lokalt på enheden).
// Ét commit pr. gem: billeder i media/, content/pages/<slug>.md og content/collection.yaml.

const TOKEN_KEY = "wo.gh.token";
const DRAFT_KEY = "wo.add.draft";
const MAX_PX = 1400;
const API = "https://api.github.com";

let ctx;         // hjælpere fra app.js
let draft;       // formularens tilstand
let photos = []; // [{ path } eksisterende | { blob, url } nye]
let orig = null; // ved redigering: { w, slug, meta, md, hasPage, draft, photos }

export const hasToken = () => !!localStorage.getItem(TOKEN_KEY);
/** Til hunt.js (specs/009): samme hjælpere uden at åbne editoren. */
export const useCtx = (helpers) => { ctx = helpers; };

const EMPTY = () => ({ brand: "", model: "", year: "", caliber: "", type: "", rating: "", notes: "", details: "",
  links: [{ label: "", url: "" }], body: "", pModel: "", pYear: "", pCaliber: "", status: "collection" });

// ------------------------------------------------------------------ rene funktioner (data)
export function slugify(s) {
  return String(s).replace(/[æÆ]/g, "ae").replace(/[øØœŒ]/g, "oe").replace(/ß/g, "ss").normalize("NFD")
    .replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-");
}

export function uniqueId(base, taken) {
  let id = base || "watch";
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** "1971" → {1971, eksakt}; "1970's" / "1973-77" / "ca. 1960" → {år, ca.}; ukendt → null */
export function yearSort(year) {
  const m = String(year).match(/(1[89]\d\d|20\d\d)/);
  if (!m) return { sort: null, approx: true };
  return { sort: Number(m[1]), approx: String(year).trim() !== m[1] };
}

const lines = (s) => String(s).split("\n").map((x) => x.trim()).filter(Boolean);
const RESERVED = /^(true|false|null|yes|no|on|off|y|n)$/i;
/** YAML-skalar i samme stil som PyYAML (resten af filerne): plain når det er sikkert, ellers 'single'
 *  og kun "dobbelt" ved linjeskift/kontroltegn. Plain skal starte med et bogstav (eller +bogstav),
 *  så tal, datoer og YAML-indikatorer altid citeres. */
function ys(v) {
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  const s = String(v);
  const plain = /^(?:[A-Za-z]|\+[A-Za-z])/.test(s) && !RESERVED.test(s) && !/[\x00-\x1f]/.test(s)
    && !/\s$/.test(s) && !s.includes(": ") && !s.includes(" #") && !s.endsWith(":");
  if (plain) return s;
  return /[\x00-\x1f]/.test(s) ? JSON.stringify(s) : `'${s.replace(/'/g, "''")}'`;
}

/** Lille YAML-emitter til vores egne strukturer (skalarer, lister af skalarer/flade objekter, indlejrede objekter). */
export function yaml(obj, ind = "") {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      if (!v.length) { out.push(`${ind}${k}: []`); continue; }
      out.push(`${ind}${k}:`);
      for (const it of v) {
        if (it && typeof it === "object") {
          Object.entries(it).filter(([, x]) => x !== undefined && x !== null && x !== "")
            .forEach(([kk, vv], j) => out.push(`${ind}${j ? "  " : "- "}${kk}: ${ys(vv)}`));
        } else out.push(`${ind}- ${ys(it)}`);
      }
    } else if (typeof v === "object") {
      out.push(`${ind}${k}:`, ...yaml(v, ind + "  "));
    } else out.push(`${ind}${k}: ${ys(v)}`);
  }
  return out;
}

export function entryText(w) {
  const order = ["id", "brand", "model", "notes", "year", "year_sort", "year_approx", "caliber", "type", "rating", "image", "page"];
  const o = Object.fromEntries(order.filter((k) => k in w).map((k) => [k, w[k]]));
  const L = yaml(o, "  ");
  L[0] = "- " + L[0].slice(2);
  return L.join("\n") + "\n";
}

export function pageText(meta, body) {
  return ["---", ...yaml(meta), "---", ""].join("\n") + "\n" + (body.trim() ? body.trim() + "\n" : "");
}

const CHANGED_ELSEWHERE = "This watch was changed elsewhere since the page was built. Reload in a few minutes and try again.";

/** [start, slut) for blokken "- id: <id>" i collection.yaml, eller null. */
function findBlock(L, id) {
  const starts = L.map((l, i) => (l.startsWith("- id:") ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < starts.length; k++) {
    if (L[starts[k]].replace(/^- id:\s*/, "").replace(/^(['"])(.*)\1$/, "$2").trim() === id) return [starts[k], starts[k + 1] ?? L.length];
  }
  return null;
}

export function removeEntry(yamlText, id) {
  const L = yamlText.split("\n");
  const b = findBlock(L, id);
  if (!b) throw new Error(CHANGED_ELSEWHERE);
  let end = b[1];
  if (end === L.length) while (end > b[0] + 1 && L[end - 1] === "") end--; // behold slut-linjeskift
  L.splice(b[0], end - b[0]);
  return L.join("\n");
}

/** Indsæt posten i alfabetisk orden efter brand og år (samme orden som /add-watch). */
export function insertEntry(yamlText, entry, brand, sort) {
  const L = yamlText.replace(/\n*$/, "\n").split("\n");
  const key = (b, y) => [b, y ?? 9999];
  const cmp = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);
  const mine = key(brand.trim(), sort);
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

export function replaceEntry(yamlText, id, entry, brand, sort, moved) {
  if (moved) return insertEntry(removeEntry(yamlText, id), entry, brand, sort);
  const L = yamlText.split("\n");
  const b = findBlock(L, id);
  if (!b) throw new Error(CHANGED_ELSEWHERE);
  let end = b[1];
  while (end > b[0] + 1 && (L[end - 1].trim() === "" || L[end - 1].startsWith("#"))) end--; // behold tomme linjer/kommentarer
  L.splice(b[0], end - b[0], ...entry.replace(/\n$/, "").split("\n"));
  return L.join("\n");
}

/** Fjern et ur fra claude-rating.yaml og ryk de efterfølgende én plads op (specs/012). */
export function removeRating(text, id) {
  const L = text.split("\n");
  const b = findBlock(L, id);
  if (!b) return text;
  let end = b[1];
  while (end > b[0] + 1 && L[end - 1].trim() === "") end--;
  const rank = Number((L.slice(b[0], end).find((l) => /^  rank:/.test(l)) || "").replace(/^  rank:\s*/, "")) || Infinity;
  L.splice(b[0], end - b[0]);
  return L.map((l) => { const m = l.match(/^  rank: (\d+)$/); return m && Number(m[1]) > rank ? `  rank: ${Number(m[1]) - 1}` : l; }).join("\n");
}

/** Gamle links til en slettet side sendes til samlingen (CLAUDE.md: slettet side → redirect). */
export function addRedirect(text, slug, target = "#/") {
  if (new RegExp(`^${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:`, "m").test(text)) return text;
  return text.replace(/\n*$/, "\n") + `${slug}: '${target}'\n`;
}

export function problems(d, nPhotos, types, ratings) {
  const p = [];
  if (!nPhotos) p.push(["photo", "Add at least one photo"]);
  if (!d.brand.trim()) p.push(["brand", "Brand"]);
  if (!d.year.trim()) p.push(["year", "Year"]);
  if (d.status === "collection") {
    if (!d.caliber.trim()) p.push(["caliber", "Caliber"]);
    if (!types.includes(d.type)) p.push(["type", "Movement type"]);
    if (!ratings.includes(d.rating)) p.push(["rating", "Rating"]);
  }
  d.links.forEach((l, i) => {
    if (l.url.trim() && !/^(https?:\/\/\S+|#\/\S+|media\/\S+)$/.test(l.url.trim())) p.push([`link${i}`, `Link ${i + 1} must start with https://`]);
  });
  return p;
}

const bodyMedia = (md) => [...String(md).matchAll(/\]\(\.\.\/\.\.\/(media\/[^)\s]+)\)/g)].map((m) => m[1]);
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } }

/** Minimal, sikker Markdown-forhåndsvisning (alt escapes først). Det rigtige render sker i buildet. */
function previewMd(md) {
  const e = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inline = (s) => e(s).replace(/!\[[^\]]*\]\(\.\.\/\.\.\/(media\/[^)\s]+)\)/g, '<img src="$1" alt="">')
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return md.trim().split(/\n\s*\n/).map((b) => {
    const h = b.match(/^(#{1,6})\s+(.*)$/);
    if (h) { const n = Math.max(h[1].length, 2); return `<h${n}>${inline(h[2])}</h${n}>`; }
    if (b.split("\n").every((l) => /^[-*] /.test(l))) return `<ul>${b.split("\n").map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`;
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
export async function gh(path, opts = {}) {
  const res = await fetch(API + path, {
    cache: "no-store", // GitHub svarer med max-age=60 – en cachet main-ref giver "not a fast forward" lige efter et commit
    ...opts,
    headers: { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}`, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) },
  });
  if (!res.ok) {
    const msg = (await res.json().catch(() => ({}))).message || res.statusText;
    const need = res.headers.get("x-accepted-github-permissions"); // fx "contents=write"
    const err = new Error(res.status === 401 ? "GitHub rejected the token (expired or deleted) – connect again with a new token." : res.status === 403 || res.status === 404
      ? `GitHub refused the token (${res.status}: ${msg}${need ? ` – needs ${need}` : ""}). Press “Check token” to see exactly what is missing.` : `GitHub: ${msg}`);
    err.status = res.status;
    err.gh = `GitHub ${res.status}: ${msg}`; // rå svar – vises ved fejl i jagt/salg
    throw err;
  }
  return opts.raw ? res.text() : res.json();
}

/** Afprøv tokenet for alt, sitet bruger – uden at ændre noget i repoet:
 *  læs (repo), skriv (en løs blob, som aldrig indgår i et commit) og Actions (start med et ugyldigt input:
 *  GitHub svarer 422, hvis tokenet må starte jobs, og 403, hvis ikke – intet job startes). */
export async function checkToken(token, repo) {
  const call = (path, opts = {}) => fetch(API + path, { cache: "no-store", ...opts, headers: { Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}) } });
  const why = async (r) => `${r.status}: ${(await r.json().catch(() => ({}))).message || r.statusText}`;
  const out = { valid: true, read: false, write: false, actions: false, notes: [] };
  const r0 = await call(`/repos/${repo}`);
  if (r0.status === 401) return { ...out, valid: false, notes: ["GitHub doesn't know this token – it has expired or been deleted."] };
  out.read = r0.ok;
  if (!r0.ok) { out.notes.push(`Can't see ${repo} (${await why(r0)}). Repository access must include ${repo.split("/")[1]}.`); return out; }
  const exp = r0.headers.get("github-authentication-token-expiration");
  if (exp) out.expires = exp;
  const r1 = await call(`/repos/${repo}/git/blobs`, { method: "POST", body: JSON.stringify({ content: "watchout token check", encoding: "utf-8" }) });
  out.write = r1.ok;
  if (!r1.ok) out.notes.push(`Can't save (${await why(r1)}). Contents must be “Read and write”.`);
  const r2 = await call(`/repos/${repo}/actions/workflows/dba-sell.yml/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main", inputs: { __check: "1" } }) });
  out.actions = r2.status === 422 || r2.ok;
  if (!out.actions) out.notes.push(`Can't start jobs (${await why(r2)}). Actions must be “Read and write”.`);
  return out;
}

/** Lenke, der udfylder GitHubs side til et nyt token (navn, ejer, rettigheder, ingen udløb). */
export const newTokenUrl = (repo, device = "iPad") => "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({
  name: `Watch Out – ${device} ${new Date().toISOString().slice(0, 10)}`, description: `Watch Out site: save watches and start jobs in ${repo}`,
  target_name: repo.split("/")[0], expires_in: "none", contents: "write", actions: "write" });

function tokenReport(c, repo) {
  const { html } = ctx;
  const row = (ok, t) => html`<li class="${ok ? "ok" : "bad"}">${ok ? "✓" : "✕"} ${t}</li>`;
  return html`<ul class="checks tokchecks">
      ${row(c.valid && c.read, `Sees ${repo}`)}${row(c.write, "Can save watches and ads (Contents: Read and write)")}
      ${row(c.actions, "Can start the DBA hunt, ads and ratings (Actions: Read and write)")}</ul>
    ${c.expires ? html`<p class="small muted">Expires ${c.expires}.</p>` : ""}
    ${c.notes.map((n) => html`<p class="small err">${n}</p>`)}`;
}

async function verifyToken(token, repo) {
  const res = await fetch(`${API}/repos/${repo}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" } });
  if (res.status === 401) throw new Error("That token isn't valid.");
  if (!res.ok) throw new Error("The token can't see the repository. Choose “Only select repositories” → " + repo.split("/")[1] + ".");
  const r = await res.json();
  if (!r.permissions?.push) throw new Error("The token can read but not write. Set Contents to “Read and write”.");
  return r;
}

const rawFile = (repo, path, ref) => gh(`/repos/${repo}/contents/${path}?ref=${ref}`, { raw: true, headers: { Accept: "application/vnd.github.raw+json" } });

/** Ét atomisk commit. plan = { binary:[{path,blob}], text:[{path,content}], remove:[path], collection?: fn, edits?: [{path,fn}], check?: async fn } */
export async function commit(repo, plan, message, onStep = () => {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const head = (await gh(`/repos/${repo}/git/ref/heads/main`)).object.sha;
    const base = await gh(`/repos/${repo}/git/commits/${head}`);
    if (plan.check) await plan.check(head);
    const text = [...plan.text];
    if (plan.collection) text.push({ path: "content/collection.yaml", content: plan.collection(await rawFile(repo, "content/collection.yaml", head)) });
    for (const e of plan.edits || []) text.push({ path: e.path, content: e.fn(await rawFile(repo, e.path, head)) });
    onStep(1);
    const tree = [];
    for (const f of plan.binary) {
      const blob = await gh(`/repos/${repo}/git/blobs`, { method: "POST", body: JSON.stringify({ content: await b64(f.blob), encoding: "base64" }) });
      tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
    }
    for (const f of text) tree.push({ path: f.path, mode: "100644", type: "blob", content: f.content });
    for (const p of plan.remove || []) tree.push({ path: p, mode: "100644", type: "blob", sha: null });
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

/** Live, når sitet har en anden build-version end den, siden blev åbnet med. */
async function waitLive(onTick) {
  const t0 = Date.now();
  while (Date.now() - t0 < 8 * 60 * 1000) {
    await new Promise((r) => setTimeout(r, 10000));
    onTick(Math.round((Date.now() - t0) / 1000));
    try {
      const h = await (await fetch(`index.html?live=${Date.now()}`, { cache: "no-store" })).text();
      const v = h.match(/<meta name="build" content="([^"]+)"/)?.[1];
      if (v && v !== ctx.BUILD) return true;
    } catch { /* bygger stadig */ }
  }
  return false;
}

// ------------------------------------------------------------------ indgange
export function renderAdd(helpers) {
  ctx = helpers;
  orig = null;
  draft = { ...EMPTY(), ...JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"), status: "collection" };
  if (!draft.links?.length) draft.links = [{ label: "", url: "" }];
  photos = photos.filter((p) => p.blob);
  draw();
}

export async function renderEdit(helpers, slug) {
  ctx = helpers;
  const d = ctx.state.data;
  const w = d.byId.get(slug) || null;
  const pageSlug = w ? w.page || null : d.pageBySlug.get(slug)?.kind === "watch" ? slug : null;
  if (!w && !pageSlug) return ctx.notFound();
  const pg = pageSlug ? await ctx.loadPage(pageSlug) : null;
  const meta = pg?.meta || {};
  const s = meta.specs || {};
  orig = { w, slug: pageSlug || w.id, meta, md: pg?.md ?? "", hasPage: !!pg };
  const imgs = w ? [w.image, ...(meta.images || []).filter((i) => i !== w.image)] : meta.images || [];
  draft = {
    ...EMPTY(),
    brand: w?.brand ?? s.brand ?? "", model: w ? w.model || "" : s.model || "", year: String(w?.year ?? s.year ?? ""),
    caliber: w?.caliber ?? s.caliber ?? "", type: w?.type || "", rating: w?.rating || "", notes: (w?.notes || []).join("\n"),
    details: String(s.details || "").split(" · ").filter(Boolean).join("\n"),
    links: (meta.links || []).map((l) => ({ ...l })), body: orig.md,
    pModel: pg ? s.model || "" : w?.model || "", pYear: pg ? String(s.year ?? "") : String(w?.year ?? ""),
    pCaliber: pg ? s.caliber || "" : w?.caliber || "", status: w ? "collection" : "archive",
  };
  if (!draft.links.length) draft.links = [{ label: "", url: "" }];
  orig.draft = JSON.parse(JSON.stringify(draft));
  photos = imgs.filter(Boolean).map((p) => ({ path: p }));
  orig.photos = photos.map((p) => p.path);
  draw();
}

const isEdit = () => !!orig;
const wasCollection = () => !!orig?.w;
const photoSrc = (p) => p.url || p.path;

// ------------------------------------------------------------------ visning
function saveDraft() { if (!isEdit()) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }

function draw() {
  const { html, set, main } = ctx;
  const d = ctx.state.data;
  const calibers = [...new Set(d.watches.map((w) => w.caliber))].sort();
  const RT = d.rating_legend;
  const name = isEdit() ? [orig.draft.brand, orig.draft.model || orig.draft.caliber].filter(Boolean).join(" ") : "";
  const back = isEdit() ? (wasCollection() ? `#/w/${orig.w.id}` : `#/p/${orig.slug}`) : "#/";

  set(main(), html`
    <div class="crumbs">${isEdit()
      ? html`<a href="${wasCollection() ? "#/" : "#/archive"}">${wasCollection() ? "Collection" : "Archive"}</a><span>›</span><a href="${back}">${name}</a><span>›</span><span>Edit</span>`
      : html`<a href="#/">Collection</a><span>›</span><span>Add a watch</span>`}</div>
    <div class="addhead"><div><h1>${isEdit() ? html`Edit <span class="muted">${name}</span>` : "Add a watch"}</h1>
      <p class="muted" style="margin-top:6px">${isEdit() ? "Change anything – or move it to the archive when it leaves the collection." : "Photo, the basics and your story – it goes straight into the collection."}</p></div>
      <span class="spacer"></span><div id="ghstatus"></div></div>
    <div class="addgrid">
      <form class="addform" id="addform" novalidate autocomplete="off">
        ${isEdit() ? html`<section class="card fsec">
          <h2>Where is it?</h2>
          <div class="statuspick" role="radiogroup" aria-label="Where is the watch">
            <label class="sp"><input type="radio" name="status" value="collection"><span><strong>In the collection</strong><small>Shown with rating and filters</small></span></label>
            <label class="sp"><input type="radio" name="status" value="archive"><span><strong>In the archive</strong><small>Sold, traded or gifted – page, photos and text stay on the site</small></span></label>
          </div>
          <p class="small note-move" id="movenote" hidden></p>
        </section>` : ""}

        <section class="card fsec">
          <h2><span class="stepn">1</span>Photos</h2>
          <label class="drop" id="drop">
            <input type="file" id="files" accept="image/*" multiple>
            <svg class="drop-ic" aria-hidden="true" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
            <strong>${isEdit() ? "Add more photos" : "Take or choose photos"}</strong>
            <span class="muted small">or drop them here · first photo is the main one</span>
          </label>
          <div class="phlist" id="phlist"></div>
          <p class="muted small">New photos are resized to ${MAX_PX} px in your browser – location and camera data are removed.</p>
        </section>

        <section class="card fsec">
          <h2><span class="stepn">2</span>The basics</h2>
          <div class="frow">
            <label class="field"><span>Brand <b class="req">*</b></span><input name="brand" list="dl-brands" placeholder="Seiko"></label>
            <label class="field"><span>Model</span><input name="model" placeholder="5 Sports SKX007"></label>
          </div>
          <div class="frow">
            <label class="field"><span>Year <b class="req">*</b></span><input name="year" placeholder="1971, 1970's, 1973-77"><small class="hint" id="yearhint"></small></label>
            <label class="field"><span>Caliber <b class="req" data-coll>*</b></span><input name="caliber" list="dl-cals" placeholder="Cal 7S26"></label>
          </div>
          <fieldset class="field" data-coll><legend>Movement <b class="req">*</b></legend>
            <div class="choice">${d.types.map((t) => html`<label class="ch ${`t-${t.replace(/[\s-]/g, "")}`}"><input type="radio" name="type" value="${t}"><span>${t}</span></label>`)}</div>
          </fieldset>
          <fieldset class="field" data-coll><legend>Rating <b class="req">*</b></legend>
            <div class="ratings">${d.ratings.map((r) => html`<label class="rt"><input type="radio" name="rating" value="${r}">${ctx.ratingBadge(r)}<span class="small">${RT[r]}</span></label>`)}</div>
          </fieldset>
          <datalist id="dl-brands">${d.brands.map((b) => html`<option value="${b}">`)}</datalist>
          <datalist id="dl-cals">${calibers.map((c) => html`<option value="${c}">`)}</datalist>
        </section>

        <section class="card fsec">
          <h2><span class="stepn">3</span>Details</h2>
          <label class="field" data-coll><span>Short notes <em class="muted">– shown on the card, one per line</em></span><textarea name="notes" rows="2" placeholder="Rotating inside bezel"></textarea></label>
          ${isEdit() && wasCollection() ? html`<div class="pagespecs">
            <p class="small muted"><strong>On the watch page</strong> – often more detailed than the card. Follows the basics above unless you change it here.</p>
            <div class="frow3">
              <label class="field"><span>Model</span><input name="pModel"></label>
              <label class="field"><span>Year</span><input name="pYear"></label>
              <label class="field"><span>Caliber</span><input name="pCaliber"></label>
            </div></div>` : ""}
          <label class="field"><span>Specifications <em class="muted">– one per line</em></span><textarea name="details" rows="3" placeholder="Size 38/12/20 (w/h/lug mm)&#10;Org box and papers"></textarea></label>
          <div class="field"><span>Links & references</span><div id="links"></div>
            <button type="button" class="btn btn-sm btn-ghost" id="addlink">+ Add link</button></div>
        </section>

        <section class="card fsec">
          <h2><span class="stepn">4</span>The story</h2>
          <div class="seg mdtabs" role="tablist"><button type="button" role="tab" data-md="write" aria-pressed="true">Write</button><button type="button" role="tab" data-md="preview" aria-pressed="false">Preview</button></div>
          <textarea name="body" id="body" rows="${isEdit() ? 14 : 10}" placeholder="How you found it, what makes it special…&#10;&#10;## Heading   **bold**   [link](https://…)   - list"></textarea>
          <div class="prose mdprev" id="mdprev" hidden></div>
        </section>
        ${isEdit() ? html`<section class="card fsec dangerzone">
          <h2>Delete this watch</h2>
          <p class="muted small">Removes the watch, its page, its photos and its Claude rating from the site. Sold or traded? Use <b>In the archive</b> above instead – then the page stays.</p>
          <button type="button" class="btn btn-danger" id="delete">Delete watch…</button>
        </section>` : ""}
      </form>

      <aside class="addside">
        <div class="card sticky">
          <div class="card-head"><h3>Preview</h3><span class="spacer"></span><button type="button" class="btn btn-sm btn-ghost" id="reset">${isEdit() ? "Undo changes" : "Clear"}</button></div>
          <div class="pv" id="pv"></div>
          <div class="checklist" id="check"></div>
          <div class="pubbar"><button type="button" class="btn btn-primary btn-lg" id="publish"></button>
            ${isEdit() ? html`<a class="btn btn-ghost" href="${back}">Cancel</a>` : ""}</div>
        </div>
      </aside>
    </div>
  `);

  const form = ctx.$("#addform");
  for (const [k, v] of Object.entries(draft)) {
    if (["type", "rating", "status"].includes(k)) { const r = v && form.querySelector(`input[name="${k}"][value="${CSS.escape(v)}"]`); if (r) r.checked = true; }
    else if (form.elements[k] && typeof v === "string") form.elements[k].value = v;
  }
  drawLinks(); drawPhotos(); update();

  form.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.link != null) draft.links[t.dataset.link][t.dataset.k] = t.value;
    else if (t.name && t.name in draft) {
      // Sidens felter følger kortets, så længe de var ens (mange sider har mere detaljerede værdier).
      const pk = { model: "pModel", year: "pYear", caliber: "pCaliber" }[t.name];
      if (pk && draft[pk] === draft[t.name]) { draft[pk] = t.value; if (form.elements[pk]) form.elements[pk].value = t.value; }
      draft[t.name] = t.value;
    }
    saveDraft(); update();
  });
  ctx.$("#addlink").addEventListener("click", () => { draft.links.push({ label: "", url: "" }); saveDraft(); drawLinks(); update(); ctx.$(`#links [data-link="${draft.links.length - 1}"]`).focus(); });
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
    if (b.dataset.act === "rm") { if (photos[i].url) URL.revokeObjectURL(photos[i].url); photos.splice(i, 1); }
    if (b.dataset.act === "main") photos.unshift(...photos.splice(i, 1));
    drawPhotos(); update();
  });

  ctx.$("#reset").addEventListener("click", () => {
    if (!confirm(isEdit() ? "Undo all changes?" : "Clear the form and photos?")) return;
    photos.forEach((p) => p.url && URL.revokeObjectURL(p.url)); photos = [];
    if (isEdit()) return renderEdit(ctx, orig.w ? orig.w.id : orig.slug);
    localStorage.removeItem(DRAFT_KEY); renderAdd(ctx);
  });
  ctx.$("#publish").addEventListener("click", () => publish());
  ctx.$("#delete")?.addEventListener("click", () => {
    const name = [orig.draft.brand, orig.draft.model || orig.draft.caliber].filter(Boolean).join(" ");
    if (confirm(`Delete ${name} for good?\n\nThe watch, its page, its photos and its Claude rating are removed from the site. (GitHub keeps the history, so it can be restored.)`)) publish(deletePlan(ctx.state.data));
  });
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
    <img src="${photoSrc(p)}" alt="Photo ${i + 1}">
    ${i === 0 ? html`<span class="tag">Main</span>` : html`<button type="button" class="mk" data-act="main" data-i="${i}" title="Make main photo">★</button>`}
    <button type="button" class="rm" data-act="rm" data-i="${i}" aria-label="Remove photo ${i + 1}">×</button>
    ${p.blob ? html`<figcaption>New · ${Math.round(p.blob.size / 1024)} KB</figcaption>` : ""}</figure>`));
}

function drawLinks() {
  const { html, set } = ctx;
  set(ctx.$("#links"), draft.links.map((l, i) => html`<div class="linkrow">
    <input data-link="${i}" data-k="label" value="${l.label}" placeholder="Label (e.g. Cal 7S26 on ranfft)" aria-label="Link ${i + 1} label">
    <input data-link="${i}" data-k="url" value="${l.url}" inputmode="url" placeholder="https://…" aria-label="Link ${i + 1} address">
    <button type="button" class="btn btn-sm btn-ghost" data-rmlink="${i}" aria-label="Remove link ${i + 1}">×</button></div>`));
}

function newId() {
  const d = ctx.state.data;
  const taken = new Set([...d.watches.map((w) => w.id), ...d.pages.map((p) => p.slug), ...Object.keys(d.redirects || {})]);
  return uniqueId(slugify([draft.brand, draft.model || draft.year].join(" ")), taken);
}

function changed() {
  if (!isEdit()) return true;
  return JSON.stringify(draft) !== JSON.stringify(orig.draft) || JSON.stringify(photos.map((p) => p.path || p.url)) !== JSON.stringify(orig.photos);
}

function buttonLabel(n) {
  if (n) return `${isEdit() ? "Save" : "Publish watch"} · ${n} missing`;
  if (!isEdit()) return "Publish watch";
  if (!changed()) return "No changes yet";
  if (wasCollection() && draft.status === "archive") return "Move to archive";
  if (!wasCollection() && draft.status === "collection") return "Move to collection";
  return "Save changes";
}

function update() {
  const { html, set } = ctx;
  const d = ctx.state.data;
  const coll = draft.status === "collection";
  ctx.$$("[data-coll]").forEach((el) => (el.hidden = !coll));
  const note = ctx.$("#movenote");
  if (note) {
    note.hidden = wasCollection() === coll;
    note.textContent = coll ? "It will join the collection – choose movement type and rating below."
      : "It leaves the collection and appears under Archive with its page, photos and text. Short notes move to the specifications; the rating is not kept.";
  }
  const ys = yearSort(draft.year);
  ctx.$("#yearhint").textContent = draft.year.trim() ? (ys.sort ? `Sorted as ${ys.sort}${ys.approx ? " (approx.)" : ""}` : "No year found – sorted last") : "";
  const w = { brand: draft.brand.trim() || "Brand", model: draft.model.trim(), year: draft.year.trim() || "Year", caliber: draft.caliber.trim() || "Caliber",
    rating: coll && d.ratings.includes(draft.rating) ? draft.rating : null, type: coll ? draft.type : "" };
  const addr = isEdit() ? (coll ? `#/w/${orig.w?.id || orig.slug}` : `#/p/${orig.slug}`) : draft.brand.trim() ? `#/w/${newId()}` : "";
  set(ctx.$("#pv"), html`<div class="wcard pvcard">
    <div class="ph">${photos[0] ? html`<img src="${photoSrc(photos[0])}" alt="">` : html`<span class="pvempty">No photo yet</span>`}</div>
    ${w.rating ? ctx.ratingBadge(w.rating) : ""}
    <div class="bd"><span class="b">${w.brand}</span><span class="m">${w.model || w.caliber}</span><span class="s">${w.year} · ${w.caliber}</span>
      <span class="row">${w.type ? ctx.typeChip(w.type) : ""}${coll ? "" : html`<span class="pill">Archive</span>`}</span></div></div>
    ${addr ? html`<p class="muted small pvpath">Address: <code>${addr}</code></p>` : ""}`);
  const probs = problems(draft, photos.length, d.types, d.ratings);
  const req = coll ? ["photo", "brand", "year", "caliber", "type", "rating"] : ["photo", "brand", "year"];
  const labels = { photo: "Photo", brand: "Brand", year: "Year", caliber: "Caliber", type: "Movement type", rating: "Rating" };
  const missing = new Set(probs.map(([k]) => k));
  set(ctx.$("#check"), html`<ul>${req.map((k) => html`<li class="${missing.has(k) ? "" : "ok"}">${labels[k]}</li>`)}
    ${probs.filter(([k]) => k.startsWith("link")).map(([, m]) => html`<li class="bad">${m}</li>`)}</ul>`);
  const btn = ctx.$("#publish");
  btn.disabled = probs.length > 0 || !changed();
  btn.textContent = buttonLabel(probs.length);
  btn.classList.toggle("btn-warn", isEdit() && wasCollection() && !coll);
}

function drawStatus() {
  const { html, set } = ctx;
  const el = ctx.$("#ghstatus");
  if (!el) return;
  set(el, hasToken()
    ? html`<span class="pill pill-ok">● Connected to GitHub</span> <button type="button" class="btn btn-sm btn-ghost" id="tokcheck">Check token</button> <button type="button" class="btn btn-sm btn-ghost" id="forget">Disconnect</button>`
    : html`<button type="button" class="btn btn-sm" id="connect">Connect to GitHub</button>`);
  ctx.$("#forget")?.addEventListener("click", () => { if (confirm("Remove the GitHub token from this device?")) { localStorage.removeItem(TOKEN_KEY); drawStatus(); } });
  ctx.$("#connect")?.addEventListener("click", () => connect());
  ctx.$("#tokcheck")?.addEventListener("click", () => showTokenCheck());
}

/** "Check token": vis præcist, hvad tokenet på denne enhed må – og tilbyd at skifte det. */
export async function showTokenCheck() {
  const { html, set } = ctx;
  const repo = ctx.state.data.site.repo;
  const o = ctx.openOverlay(html`<div class="card connect" role="dialog" aria-labelledby="tc-t">
    <div class="card-head"><h3 id="tc-t">GitHub token on this device</h3><span class="spacer"></span><button class="btn btn-sm btn-ghost" data-close aria-label="Close">×</button></div>
    <div class="card-pad"><div id="tcres"><p class="muted"><span class="spin" aria-hidden="true"></span>Checking…</p></div>
      <p class="small muted">The installed app and Safari each keep their own token.</p>
      <div class="row"><span class="spacer"></span><button class="btn" id="tcnew">Use a new token</button><button class="btn btn-primary" data-close>Close</button></div></div></div>`);
  ctx.$("#tcnew", o).addEventListener("click", () => { ctx.closeOverlay(); connect(() => drawStatus()); });
  try {
    const c = await checkToken(localStorage.getItem(TOKEN_KEY), repo);
    set(ctx.$("#tcres", o), html`${c.valid && c.read && c.write && c.actions ? html`<p><b>Everything works.</b></p>` : html`<p><b>Something is missing</b> – press <b>Use a new token</b>; the GitHub page comes filled in.</p>`}${tokenReport(c, repo)}`);
  } catch (e) { set(ctx.$("#tcres", o), html`<p class="err">${e.message}</p>`); }
}

export function connect(then) {
  const { html } = ctx;
  const repo = ctx.state.data.site.repo;
  const o = ctx.openOverlay(html`<div class="card connect" role="dialog" aria-labelledby="cn-t">
    <div class="card-head"><h3 id="cn-t">Connect this device to GitHub</h3><span class="spacer"></span><button class="btn btn-sm btn-ghost" data-close aria-label="Close">×</button></div>
    <div class="card-pad">
      <p class="muted small">Watches are saved straight into the site's repository. This needs a personal token – once per device. Only the owner of <b>${repo}</b> can make one.</p>
      <ol class="steps">
        <li><a class="btn btn-sm" href="${newTokenUrl(repo, /iPad|Macintosh/.test(navigator.userAgent) && "ontouchend" in document ? "iPad" : /iPhone|Android/.test(navigator.userAgent) ? "phone" : "computer")}" target="_blank" rel="noopener">Create a token on GitHub ↗</a>
          <span class="small muted">– name, no expiry, <b>Contents</b> and <b>Actions: Read and write</b> are filled in.</span></li>
        <li>Under <b>Repository access</b> choose <b>Only select repositories → ${repo.split("/")[1]}</b>. Check that Contents and Actions say <b>Read and write</b>, then <b>Generate token</b> and copy it.</li>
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
      const c = await checkToken(tok.value.trim(), repo);
      if (!c.valid || !c.read || !c.write) {
        ctx.set(ctx.$("#tokerr", o), tokenReport(c, repo));
        b.disabled = false; b.textContent = "Connect"; return;
      }
      localStorage.setItem(TOKEN_KEY, tok.value.trim());
      ctx.closeOverlay(); drawStatus();
      ctx.toast(c.actions ? "Connected to GitHub – everything works" : "Connected – but this token can't start jobs (Actions). Press “Check token”.");
      then?.();
    } catch (e) { ctx.$("#tokerr", o).textContent = e.message; b.disabled = false; b.textContent = "Connect"; }
  };
  ctx.$("#tokgo", o).addEventListener("click", go);
  tok.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
}

// ------------------------------------------------------------------ gem
function cleanLinks() {
  return draft.links.map((l) => ({ label: l.label.trim() || hostOf(l.url.trim()), url: l.url.trim(), kind: l.kind || undefined })).filter((l) => l.url);
}

/** Specifikationer; ved arkivering flyttes kortets noter med, så samlerens tekst ikke går tabt. */
function detailLines(coll) {
  const det = lines(draft.details);
  if (coll || !wasCollection()) return det;
  return [...lines(draft.notes).filter((n) => !det.includes(n)), ...det];
}

/** Commit-planen ud fra formularen. */
function buildPlan(d, now = new Date()) {
  const coll = draft.status === "collection";
  const edit = isEdit();
  const slug = edit ? orig.slug : newId();
  const id = edit ? orig.w?.id || (d.byId.has(slug) ? uniqueId(slug, new Set(d.watches.map((w) => w.id))) : slug) : slug;
  const dir = `media/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}`;
  const stamp = now.getTime().toString(36);
  let n = 0;
  const binary = [];
  const images = photos.map((p) => {
    if (p.path) return p.path;
    const path = edit ? `${dir}/${slug}-${stamp}${++n}.jpg` : `${dir}/${slug}-${++n}.jpg`;
    binary.push({ path, blob: p.blob });
    return path;
  });

  // ursiden – for ure fra samlingen har siden sine egne (ofte mere detaljerede) felter
  const own = edit && wasCollection();
  const pModel = (own ? draft.pModel : draft.model).trim();
  const pYear = (own ? draft.pYear : draft.year).trim();
  const pCal = (own ? draft.pCaliber : draft.caliber).trim();
  const oldTitle = orig?.meta?.title;
  const oldAuto = orig ? [orig.draft.brand, own ? orig.draft.pModel : orig.draft.model].filter(Boolean).join(" ") : null;
  const autoTitle = [draft.brand.trim(), pModel].filter(Boolean).join(" ");
  const meta = {
    title: oldTitle && oldTitle !== oldAuto ? oldTitle : autoTitle || draft.brand.trim(),
    kind: "watch",
    specs: { brand: draft.brand.trim(), model: pModel, year: pYear, caliber: pCal, details: detailLines(coll).join(" · ") },
    links: cleanLinks().length ? cleanLinks() : undefined,
    images,
    source: orig?.meta?.source ? { wordpress_id: orig.meta.source.wordpress_id, url: orig.meta.source.url, modified: orig.meta.source.modified } : undefined,
  };
  const text = [{ path: `content/pages/${slug}.md`, content: pageText(meta, draft.body) }];

  // samlingen
  const ys = yearSort(draft.year);
  const keepSort = edit && orig.w && String(orig.w.year) === draft.year.trim(); // bevar samlerens sorteringsår
  const sort = keepSort ? orig.w.year_sort ?? null : ys.sort;
  const notes = lines(draft.notes);
  const entry = coll ? entryText({
    id, brand: draft.brand.trim(), model: draft.model.trim() || undefined, notes: notes.length ? notes : undefined,
    year: draft.year.trim(), year_sort: sort ?? undefined, year_approx: keepSort ? orig.w.year_approx : ys.approx,
    caliber: draft.caliber.trim(), type: draft.type, rating: draft.rating, image: images[0], page: slug,
  }) : null;
  let collection = null;
  if (!edit) collection = (t) => insertEntry(t, entry, draft.brand, sort);
  else if (wasCollection() && coll) {
    const moved = orig.w.brand !== draft.brand.trim() || (orig.w.year_sort ?? null) !== (sort ?? null);
    collection = (t) => replaceEntry(t, orig.w.id, entry, draft.brand, sort, moved);
  } else if (wasCollection() && !coll) collection = (t) => removeEntry(t, orig.w.id);
  else if (coll) collection = (t) => { if (findBlock(t.split("\n"), id)) throw new Error("Already in the collection – reload the page."); return insertEntry(t, entry, draft.brand, sort); };

  // billeder, der ikke længere bruges, slettes – medmindre et andet ur eller dokument også bruger dem
  const refs = (imgs, md, links) => new Set([...imgs, ...bodyMedia(md), ...links.map((l) => String(l.url)).filter((u) => u.startsWith("media/"))]);
  const remove = [];
  if (edit) {
    const before = refs([...orig.photos, ...(orig.meta.images || [])], orig.md, orig.meta.links || []);
    const after = refs(images, draft.body, meta.links || []);
    const shared = new Set(d.shared_media || []);
    for (const p of before) if (!after.has(p) && !shared.has(p)) remove.push(p);
  }

  const title = [draft.brand.trim(), (coll ? draft.model.trim() : pModel)].filter(Boolean).join(" ");
  const message = !edit ? `Nyt ur: ${title} (tilføjet via sitet)`
    : wasCollection() && !coll ? `Arkivér ur: ${title} (via sitet)`
      : !wasCollection() && coll ? `Flyt til samlingen: ${title} (via sitet)` : `Ret ur: ${title} (via sitet)`;
  return { id, slug, coll, title, message, plan: { binary, text, remove, collection }, target: coll ? `#/w/${id}` : `#/p/${slug}` };
}

/** Slet uret helt: samlingspost, side, billeder (som ikke deles) og Claude-rating – i ét commit (specs/012). */
function deletePlan(d) {
  const coll = wasCollection();
  const remove = [];
  if (orig.hasPage) remove.push(`content/pages/${orig.slug}.md`);
  const shared = new Set(d.shared_media || []);
  const mine = new Set([...orig.photos, ...(orig.meta.images || []), ...bodyMedia(orig.md),
    ...(orig.meta.links || []).map((l) => String(l.url)).filter((u) => u.startsWith("media/"))]);
  for (const p of mine) if (!shared.has(p)) remove.push(p);
  const edits = [];
  if (coll) edits.push({ path: "content/claude-rating.yaml", fn: (t) => removeRating(t, orig.w.id) });
  if (orig.hasPage) edits.push({ path: "content/redirects.yaml", fn: (t) => addRedirect(t, orig.slug) });
  const title = [orig.draft.brand, orig.draft.model || orig.draft.pModel].filter(Boolean).join(" ") || orig.slug;
  return {
    title, coll: false, deleted: true, verb: "Deleting", target: coll ? "#/" : "#/archive",
    message: `Slet ur: ${title} (via sitet)`,
    plan: { binary: [], text: [], remove, edits, collection: coll ? (t) => removeEntry(t, orig.w.id) : null,
      check: async (head) => {
        const repo = ctx.state.data.site.repo;
        const gone = orig.hasPage ? await rawFile(repo, `content/pages/${orig.slug}.md`, head).then(() => false, (e) => e.status === 404)
          : !findBlock((await rawFile(repo, "content/collection.yaml", head)).split("\n"), orig.w.id);
        if (gone) throw Object.assign(new Error("This watch has already been deleted – the site will show it in a minute."), { done: true });
      } },
  };
}

async function publish(given) {
  if (!hasToken()) return connect(() => publish(given));
  const { html, set } = ctx;
  const repo = ctx.state.data.site.repo;
  const job = given || buildPlan(ctx.state.data);
  if (isEdit() && orig.hasPage) {
    // Stop, hvis siden er ændret et andet sted, siden denne version af sitet blev bygget.
    job.plan.check = async (head) => {
      const cur = await rawFile(repo, `content/pages/${orig.slug}.md`, head);
      if (cur.split(/^---[ \t]*$/m).slice(2).join("---").trim() !== orig.md.trim()) throw new Error(CHANGED_ELSEWHERE);
    };
  }
  const verb = job.verb || (!isEdit() ? "Publishing" : job.coll === wasCollection() ? "Saving" : job.coll ? "Moving to the collection:" : "Moving to the archive:");
  const steps = ["Reading the collection", "Uploading photos", "Saving to GitHub", "Building the site", "Live"];
  const o = ctx.openOverlay(html`<div class="card publishing" role="dialog" aria-live="polite">
    <div class="card-pad"><h3>${verb} ${job.title}</h3>
      <ol class="pubsteps">${steps.map((s, i) => html`<li data-s="${i}">${s}</li>`)}</ol>
      <p class="muted small" id="pubmsg"></p><div class="row" id="pubact"></div></div></div>`);
  o.dataset.locked = "1";
  const step = (n) => ctx.$$(".pubsteps li", o).forEach((li) => { const s = Number(li.dataset.s); li.className = s < n ? "done" : s === n ? "now" : ""; });
  step(0);
  try {
    await commit(repo, job.plan, job.message, step);
    step(3);
    delete o.dataset.locked; // gemt – nu må vinduet gerne lukkes, mens sitet bygger
    if (!isEdit()) localStorage.removeItem(DRAFT_KEY);
    photos = [];
    const live = await waitLive((s) => { ctx.$("#pubmsg", o).textContent = `GitHub is building the site… ${s} s (usually about a minute). You can close this – it will update by itself.`; });
    if (live) {
      step(5);
      ctx.$("#pubmsg", o).textContent = job.deleted ? `${job.title} has been deleted.` : `${job.title} is ${job.coll ? "in the collection" : "in the archive"}.`;
      set(ctx.$("#pubact", o), html`<a class="btn btn-primary" href="${job.target}" id="view">${job.deleted ? (job.target === "#/" ? "Back to the collection" : "Back to the archive") : "View the watch"}</a>${isEdit() ? "" : html`<a class="btn" href="#/add" id="another">Add another</a>`}`);
      // Hent de nye data: skift adresse og genindlæs.
      ctx.$("#view", o).addEventListener("click", (e) => { e.preventDefault(); location.hash = job.target; location.reload(); });
      ctx.$("#another", o)?.addEventListener("click", (e) => { e.preventDefault(); location.hash = "#/add"; location.reload(); });
    } else {
      ctx.$("#pubmsg", o).textContent = "Saved to GitHub, but the build is taking longer than usual.";
      set(ctx.$("#pubact", o), html`<a class="btn" href="https://github.com/${repo}/actions" target="_blank" rel="noopener">See the build on GitHub ↗</a>`);
    }
  } catch (e) {
    delete o.dataset.locked;
    ctx.$("#pubmsg", o).textContent = e.done ? e.message : e.message + " Nothing was changed – your edits are kept.";
    ctx.$$(".pubsteps li.now", o).forEach((li) => (li.className = "fail"));
    set(ctx.$("#pubact", o), html`<button class="btn" data-close>Back to the form</button>`);
    if (e.status === 401) { localStorage.removeItem(TOKEN_KEY); drawStatus(); }
  }
}
