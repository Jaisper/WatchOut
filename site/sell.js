// Watch Out – sælg et ur på DBA (specs/014). Kun for ejeren, indlæses på #/sell/<id>.
// Starter dba-sell.yml (Claude skriver et annonceudkast i sell/<id>.json) og viser udkastet med kopiér-knapper,
// prisforslag og billeder. Sitet logger aldrig ind på DBA – samleren indsætter selv annoncen.

const WORKFLOW = "dba-sell.yml";
const DBA_CREATE = "https://www.dba.dk/create-item/start";
const POLL_MS = 10000;
let ctx, el, w, timer;

const repo = () => ctx.state.data.site.repo;
const runKey = () => `wo.sell.run.${w.id}`;
const saved = () => JSON.parse(localStorage.getItem(runKey()) || "null");
const kr = (n) => `${Number(n).toLocaleString("da-DK")} kr.`;
const minutes = (from) => Math.max(0, Math.round((Date.now() - Date.parse(from)) / 60000));
const CONF = { high: "high confidence", medium: "medium confidence", low: "low confidence – few comparable listings" };

export async function renderSell(helpers, id) {
  ctx = helpers;
  clearTimeout(timer);
  const { html, set, main, state } = ctx;
  w = state.data.byId.get(id);
  if (!w) return ctx.notFound();
  ctx.add.useCtx(helpers);
  set(main(), html`
    <div class="crumbs"><a href="#/w/${w.id}">${w.brand} ${w.model}</a><span>›</span><span>Sell on DBA</span></div>
    <div class="sellhead">
      <div><h1>Sell on DBA</h1>
        <p class="muted">Claude writes a Danish ad for <b>${w.brand} ${w.model}</b> – headline, text and a price suggestion
          based on comparable listings on DBA. You paste it into DBA yourself; the site never logs in to DBA.</p></div>
    </div>
    <section class="card sellctl"><div class="row">
      <button class="btn btn-primary" id="swrite" type="button">Write the ad</button>
      <a class="btn" href="${DBA_CREATE}" target="_blank" rel="noopener">Open DBA ↗</a>
      <span class="spacer"></span>
      <a class="btn btn-ghost btn-sm" href="#/w/${w.id}">← Back to the watch</a></div>
      <p class="small hstatus" id="sstatus" role="status" aria-live="polite"></p>
    </section>
    <div id="sdraft"><p class="muted"><span class="spin" aria-hidden="true"></span> Looking for an earlier draft…</p></div>`);
  el = main();
  ctx.$("#swrite", el).addEventListener("click", start);
  await showDraft();
  resume();
}

// ------------------------------------------------------------------ annoncen og dens versioner
// sell/<id>.json = {id, versions: [...]}, ældste først. Claude lægger versioner til via workflowet;
// samlerens rettelser gemmes her som en ny version (source: "edited") – ingen version overskrives.
let ads = null, sha = null, cur = 0, dirty = false;

const SRC = { claude: "Claude", edited: "edited by you" };
const when = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const b64decode = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
function b64encode(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function loadAds() {
  try {
    const f = await ctx.add.gh(`/repos/${repo()}/contents/sell/${w.id}.json?ref=main&t=${Date.now()}`);
    const d = JSON.parse(b64decode(f.content));
    // ældre format (ét udkast) vises som version 1
    const v = d.versions ? d : { id: d.id, versions: [{ n: 1, source: "claude", saved: `${d.created}T12:00:00Z`, ...d }] };
    return { ads: v, sha: f.sha };
  } catch (e) {
    if (e.status === 404) return { ads: null, sha: null };
    throw e;
  }
}

async function showDraft(pick) {
  const { html, set, $ } = ctx;
  const box = $("#sdraft", el);
  try { ({ ads, sha } = await loadAds()); } catch (e) { set(box, html`<p class="err">${e.message}</p>`); return; }
  $("#swrite", el).textContent = ads ? "Write a new version" : "Write the ad";
  if (!ads) { set(box, html`<div class="card empty"><h2>No ad yet</h2><p class="muted">Press <b>Write the ad</b> – it takes a few minutes on GitHub.</p></div>`); return; }
  const vs = ads.versions;
  cur = Math.min(Math.max(1, pick || vs.length), vs.length);
  const d = vs[cur - 1];
  dirty = false;
  const imgs = d.images?.length ? d.images : (w.images.length ? w.images : [w.image].filter(Boolean));
  const p = d.price;
  set(box, html`
    <div class="sellgrid">
      <section class="card sellad">
        <div class="card-head"><h2>The ad</h2><span class="spacer"></span>
          ${vs.length > 1 ? html`<label class="small muted">Version <select id="sver" class="select">${[...vs].reverse().map((v) =>
            html`<option value="${v.n}" ${v.n === cur ? "selected" : ""}>v${v.n} · ${SRC[v.source] || v.source} · ${when(v.saved)}${v.n === vs.length ? " (latest)" : ""}</option>`)}</select></label>`
            : html`<span class="muted small">v1 · ${SRC[d.source] || d.source} · ${when(d.saved)}</span>`}</div>
        <p class="small muted sellnote">In Danish. Edit anything below and press <b>Save as new version</b> – earlier versions are kept.</p>
        <label class="field"><span>Headline <em class="muted" id="hlen"></em></span>
          <div class="copyrow"><input id="shead" value="${d.headline}" maxlength="70"><button class="btn btn-sm" data-copy="shead" type="button">Copy</button></div></label>
        <label class="field"><span>Text</span>
          <textarea id="sbody" rows="18">${d.body}</textarea></label>
        <label class="field sask"><span>Your price <em class="muted">(kr.)</em></span>
          <div class="copyrow"><input id="sask" inputmode="numeric" value="${d.ask ?? p.ask}" maxlength="7"><button class="btn btn-sm" data-copy="sask" type="button">Copy</button></div></label>
        <div class="row"><button class="btn btn-sm" data-copy="sbody" type="button">Copy text</button>
          <button class="btn btn-sm btn-ghost" data-copy="all" type="button">Copy headline + text</button>
          <span class="spacer"></span>
          <button class="btn btn-sm btn-primary" id="sstore" type="button" disabled>Save as new version</button></div>
        <p class="small hstatus" id="sstorestatus" role="status" aria-live="polite"></p>
      </section>
      <aside class="sellside">
        <section class="card sellprice">
          <div class="muted small eyebrowish">Claude's price suggestion</div>
          <div class="price">${kr(p.ask)}</div>
          <div class="muted small">Realistic range ${kr(p.low)} – ${kr(p.high)} · ${CONF[p.confidence] || p.confidence}</div>
          <p class="small">${p.reasoning}</p>
          ${d.comparables?.length ? html`<div class="comps"><div class="muted small">Based on</div>
            ${d.comparables.map((c) => html`<a class="lrow" href="${c.url}" target="_blank" rel="noopener"><b>${c.title} ↗</b>
              <span class="small muted">${c.price ? kr(c.price) : "no price"}</span></a>`)}</div>` : ""}
        </section>
        <section class="card sellphotos">
          <div class="card-head"><h2>Photos</h2><span class="spacer"></span><span class="muted small">${imgs.length}</span></div>
          <div class="sphotos">${imgs.map((src, n) => html`<button type="button" class="sphoto" data-photo="${n}" title="Photo ${n + 1}">${ctx.img(src, `Photo ${n + 1}`)}</button>`)}</div>
          <button class="btn btn-sm" id="ssave" type="button" hidden>Save photos</button>
          <p class="small muted" id="sphint">Tap a photo to see it full size – then touch and hold it and choose “Save to Photos”.</p>
        </section>
        <section class="card sellsteps"><ol class="small">
          <li>Copy the headline and the text.</li><li>Save the photos.</li>
          <li><a href="${DBA_CREATE}" target="_blank" rel="noopener">Open DBA ↗</a>, choose category <b>Ure</b>, paste and add the photos.</li>
          <li>Set the price.</li></ol></section>
      </aside>
    </div>`);
  const head = $("#shead", el);
  const len = () => ($("#hlen", el).textContent = `${head.value.length}/70`);
  len();
  const store = $("#sstore", el);
  box.oninput = (e) => {
    if (e.target === head) len();
    if (["shead", "sbody", "sask"].includes(e.target.id)) { dirty = true; store.disabled = false; }
  };
  box.onchange = (e) => {
    if (e.target.id !== "sver") return;
    if (dirty && !confirm("Discard your unsaved changes?")) { e.target.value = cur; return; }
    showDraft(Number(e.target.value));
  };
  box.onclick = (e) => {
    if (e.target.closest("#sstore")) return saveVersion();
    const ph = e.target.closest("[data-photo]");
    if (ph) return ctx.openLightbox(imgs, Number(ph.dataset.photo), "Photo for the ad");
    const b = e.target.closest("[data-copy]");
    if (!b) return;
    const v = (id) => $(`#${id}`, el).value;
    const text = b.dataset.copy === "all" ? `${v("shead")}\n\n${v("sbody")}` : v(b.dataset.copy);
    navigator.clipboard?.writeText(text).then(() => ctx.toast("Copied"), () => ctx.toast("Couldn't copy – select the text and copy it"));
  };
  setupSave(imgs);
}

/** Gem de rettede felter som en ny version i sell/<id>.json (GitHub contents API, med sha mod samtidige ændringer). */
async function saveVersion() {
  const { $, html, set } = ctx;
  const st = $("#sstorestatus", el);
  const headline = $("#shead", el).value.trim();
  const body = $("#sbody", el).value.replace(/\s+$/, "");
  const ask = Number($("#sask", el).value.replace(/[.\s]/g, ""));
  if (!headline || headline.length > 70) return set(st, html`<span class="err">The headline must be 1–70 characters.</span>`);
  if (!body) return set(st, html`<span class="err">The text is empty.</span>`);
  if (!Number.isInteger(ask) || ask <= 0) return set(st, html`<span class="err">The price must be a whole number of kroner.</span>`);
  const store = $("#sstore", el);
  store.disabled = true;
  set(st, html`<span class="spin" aria-hidden="true"></span>Saving…`);
  const base = ads.versions[cur - 1];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const fresh = await loadAds(); // nyeste fil og sha – en Claude-version kan være kommet til imens
      const all = fresh.ads || { id: w.id, versions: [] };
      const now = new Date();
      const v = { ...base, n: all.versions.length + 1, source: "edited", saved: now.toISOString().replace(/\.\d+Z$/, "Z"),
        created: now.toISOString().slice(0, 10), headline, body, price: base.price, ask }; // din pris; Claudes forslag står urørt i price
      const next = { id: w.id, versions: [...all.versions, v] };
      await ctx.add.gh(`/repos/${repo()}/contents/sell/${w.id}.json`, { method: "PUT", body: JSON.stringify({
        message: `DBA-annonce: ${w.id} v${v.n} – rettet (via sitet)`, branch: "main",
        content: b64encode(JSON.stringify(next, null, 2) + "\n"), ...(fresh.sha ? { sha: fresh.sha } : {}) }) });
      ctx.toast(`Saved as version ${v.n}`);
      return showDraft(v.n);
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && attempt < 2) continue; // filen ændret imens – prøv igen
      store.disabled = false;
      return set(st, html`<span class="err">${e.message}</span>`);
    }
  }
}

/** iPad/iPhone: delearket kan gemme billederne i Fotos i ét hug. */
async function setupSave(imgs) {
  const btn = ctx.$("#ssave", el);
  const probe = new File([new Blob()], "x.jpg", { type: "image/jpeg" });
  if (!navigator.canShare?.({ files: [probe] }) || !imgs.length) return;
  btn.hidden = false;
  ctx.$("#sphint", el).textContent = "“Save photos” opens the share sheet – choose “Save Images”.";
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      const files = await Promise.all(imgs.map(async (src, n) => {
        const b = await (await fetch(src)).blob();
        return new File([b], `${w.id}-${n + 1}.${(src.split(".").pop() || "jpg").toLowerCase()}`, { type: b.type || "image/jpeg" });
      }));
      await navigator.share({ files, title: `${w.brand} ${w.model}` });
    } catch (e) { if (e.name !== "AbortError") ctx.toast("Couldn't share the photos – open them one by one"); }
    btn.disabled = false;
  });
}

// ------------------------------------------------------------------ jobbet på GitHub (som hunt.js)
function status(msg, run, busy = true) {
  const { html, set, $ } = ctx;
  const s = $("#sstatus", el);
  if (!s) return;
  set(s, html`${busy ? html`<span class="spin" aria-hidden="true"></span>` : ""}${msg}${run ? html` · <a href="${run.html_url}" target="_blank" rel="noopener">See the run on GitHub ↗</a>` : ""}`);
  const b = $("#swrite", el);
  if (b) b.disabled = busy;
}

function explain(e) {
  const { html, set, $ } = ctx;
  if (e.status === 403 || e.status === 404) {
    set($("#sstatus", el), html`<span class="err">The token can't start GitHub Actions.</span> On GitHub open
      <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">your fine-grained tokens ↗</a>,
      edit the Watch Out token and set <b>Permissions → Actions</b> to <b>Read and write</b>. Then try again. <span class="muted">(${e.gh || e.message})</span><br><span class="small muted">Works in Safari but not in the installed app? The app keeps its own copy of the token – open <a href="#/add">Add a watch</a>, press <b>Disconnect</b> and paste the token again.</span>`);
  } else set($("#sstatus", el), html`<span class="err">${e.message}</span>`);
  $("#swrite", el).disabled = false;
}

async function start() {
  if (dirty && !confirm("You have unsaved changes – save them first, or they will be lost when the new version arrives. Continue anyway?")) return;
  if (!confirm(`Let Claude write a DBA ad for ${w.brand} ${w.model}? It runs on GitHub for a few minutes and uses the Claude key saved in the repository.`)) return;
  status("Starting…");
  const since = new Date(Date.now() - 5000).toISOString();
  try {
    await ctx.add.gh(`/repos/${repo()}/actions/workflows/${WORKFLOW}/dispatches`,
      { method: "POST", raw: true, body: JSON.stringify({ ref: "main", inputs: { watch: w.id } }) });
  } catch (e) { return explain(e); }
  localStorage.setItem(runKey(), JSON.stringify({ since }));
  timer = setTimeout(poll, 4000);
}

async function resume() {
  try {
    if (saved()) return await poll();
  } catch { /* stille */ }
  status("", null, false);
}

async function latest(since) {
  const r = await ctx.add.gh(`/repos/${repo()}/actions/workflows/${WORKFLOW}/runs?per_page=5&event=workflow_dispatch`);
  // run-name i workflowet indeholder urets id, så vi finder netop dette urs kørsel
  return (r.workflow_runs || []).find((x) => x.created_at >= since && x.display_title?.endsWith(` ${w.id}`)) || null;
}

async function poll() {
  const s = saved();
  if (!s || !el.isConnected || !location.hash.startsWith(`#/sell/${w.id}`)) return;
  try {
    const run = s.id ? await ctx.add.gh(`/repos/${repo()}/actions/runs/${s.id}`) : await latest(s.since);
    if (!run) {
      if (Date.now() - Date.parse(s.since) > 3 * 60 * 1000) { localStorage.removeItem(runKey()); return status("GitHub didn't start the job – try again.", null, false); }
      status("Waiting for GitHub to start…"); timer = setTimeout(poll, 5000); return;
    }
    localStorage.setItem(runKey(), JSON.stringify({ ...s, id: run.id }));
    if (run.status !== "completed") {
      status(run.status === "queued" ? "Queued on GitHub…" : `Claude is writing the ad and checking prices on DBA… ${minutes(run.run_started_at || run.created_at)} min (usually 3–6)`, run);
      timer = setTimeout(poll, POLL_MS);
      return;
    }
    localStorage.removeItem(runKey());
    if (run.conclusion !== "success") return status(run.conclusion === "cancelled" ? "The job was cancelled." : "The job failed – open the run to see why.", run, false);
    status("Done – here is the new version.", null, false);
    await showDraft();
  } catch (e) { explain(e); }
}
