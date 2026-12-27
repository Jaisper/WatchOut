// Watch Out – start DBA-jagten fra sitet (specs/009). Indlæses kun for ejeren på emnet med hunt: true.
// Starter GitHub Actions-workflowet dba-hunt.yml med ejerens token og følger kørslen via api.github.com.
// Sitet kontakter aldrig DBA selv; jobbet committer hunt/results.json, og sitet genudgives.

const WORKFLOW = "dba-hunt.yml";
const RUN_KEY = "wo.hunt.run";
const POLL_MS = 15000;
const FOCUS_RE = /^[\p{L}\p{N} .+-]{0,60}$/u; // samme regel som workflowet
let ctx, el, timer;

const repo = () => ctx.state.data.site.repo;
const saved = () => JSON.parse(localStorage.getItem(RUN_KEY) || "null");
const minutes = (from) => Math.max(0, Math.round((Date.now() - Date.parse(from)) / 60000));

export function renderHuntControls(helpers, target) {
  ctx = helpers;
  el = target;
  ctx.add.useCtx(helpers);
  clearTimeout(timer);
  const { html, set } = ctx;
  set(el, html`<form class="huntctl" id="huntform" novalidate>
      <label class="field"><span>Focus <em class="muted">(optional)</em></span>
        <input id="hfocus" maxlength="60" autocomplete="off" placeholder="All searches – or e.g. hi-beat, seiko 6139"></label>
      <label class="field hmax"><span>Max price <em class="muted">(kr.)</em></span>
        <input id="hmax" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="No limit"></label>
      <button class="btn btn-primary" id="hrun" type="submit">Run hunt</button>
    </form>
    <p class="small hstatus" id="hstatus" role="status" aria-live="polite"></p>`);
  ctx.$("#huntform", el).addEventListener("submit", (e) => { e.preventDefault(); start(); });
  resume();
}

function status(msg, run, busy = true) {
  const { html, set } = ctx;
  const s = ctx.$("#hstatus", el);
  if (!s) return;
  set(s, html`${busy ? html`<span class="spin" aria-hidden="true"></span>` : ""}${msg}${run ? html` · <a href="${run.html_url}" target="_blank" rel="noopener">See the run on GitHub ↗</a>` : ""}`);
  ctx.$("#hrun", el).disabled = busy;
}

function explain(e) {
  const { html, set } = ctx;
  if (e.status === 403 || e.status === 404) {
    set(ctx.$("#hstatus", el), html`<span class="err">The token can't start GitHub Actions.</span> On GitHub open
      <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">your fine-grained tokens ↗</a>,
      edit the Watch Out token and set <b>Permissions → Actions</b> to <b>Read and write</b>. Then try again. <span class="muted">(${e.gh || e.message})</span><br><span class="small muted">Works in Safari but not in the installed app? The app keeps its own copy of the token – open <a href="#/add">Add a watch</a>, press <b>Disconnect</b> and paste the token again.</span>`);
  } else set(ctx.$("#hstatus", el), html`<span class="err">${e.message}</span>`);
  ctx.$("#hrun", el).disabled = false;
}

async function start() {
  const focus = ctx.$("#hfocus", el).value.trim();
  const max = ctx.$("#hmax", el).value.replace(/[.\s]/g, "");
  if (!FOCUS_RE.test(focus)) return status("Focus may only contain letters, numbers, spaces and . + -", null, false);
  if (!/^\d{0,7}$/.test(max)) return status("Max price must be a whole number of kroner.", null, false);
  if (!confirm("Start a DBA hunt? It runs on GitHub for about 10–20 minutes and uses the Claude key saved in the repository.")) return;
  status("Starting…");
  const since = new Date(Date.now() - 5000).toISOString();
  try {
    await ctx.add.gh(`/repos/${repo()}/actions/workflows/${WORKFLOW}/dispatches`,
      { method: "POST", raw: true, body: JSON.stringify({ ref: "main", inputs: { focus, max_price: max } }) });
  } catch (e) { return explain(e); }
  localStorage.setItem(RUN_KEY, JSON.stringify({ since }));
  timer = setTimeout(poll, 4000);
}

/** Åbnes siden igen, fortsætter vi med en kørsel i gang – også en startet fra GitHub eller en anden enhed. */
async function resume() {
  try {
    if (saved()) return await poll();
    const run = await latest();
    if (run && run.status !== "completed") return follow(run);
  } catch { /* stille – knappen virker stadig */ }
  status("", null, false);
}

async function latest(since) {
  const r = await ctx.add.gh(`/repos/${repo()}/actions/workflows/${WORKFLOW}/runs?per_page=1`);
  const run = r.workflow_runs?.[0];
  if (!run) return null;
  if (since && run.created_at < since) return null; // vores kørsel er ikke registreret endnu
  return run;
}

async function poll() {
  const s = saved();
  try {
    const run = s?.id ? await ctx.add.gh(`/repos/${repo()}/actions/runs/${s.id}`) : await latest(s?.since);
    if (!run) { status("Waiting for GitHub to start the hunt…"); timer = setTimeout(poll, 5000); return; }
    localStorage.setItem(RUN_KEY, JSON.stringify({ ...s, id: run.id }));
    if (run.status === "completed") return finished(run);
    follow(run);
  } catch (e) { explain(e); }
}

function follow(run) {
  if (!saved()?.id) localStorage.setItem(RUN_KEY, JSON.stringify({ since: run.created_at, id: run.id }));
  const m = minutes(run.run_started_at || run.created_at);
  status(run.status === "queued" ? "Queued on GitHub…" : `Hunting on DBA… ${m} min (usually 10–20)`, run);
  timer = setTimeout(poll, POLL_MS);
}

async function finished(run) {
  if (run.conclusion !== "success") {
    localStorage.removeItem(RUN_KEY);
    status(run.conclusion === "cancelled" ? "The hunt was cancelled." : "The hunt failed – open the run to see why.", run, false);
    return;
  }
  if (Date.now() - Date.parse(run.updated_at) > 15 * 60 * 1000) { localStorage.removeItem(RUN_KEY); status("", null, false); return; } // længst udgivet
  status("Done – publishing the new results…", run);
  const t0 = Date.now();
  while (Date.now() - t0 < 10 * 60 * 1000) {
    await new Promise((r) => (timer = setTimeout(r, 10000)));
    if (!el.isConnected) return; // brugeren er gået videre; resume() tager over næste gang
    try {
      const h = await (await fetch(`index.html?live=${Date.now()}`, { cache: "no-store" })).text();
      const v = h.match(/<meta name="build" content="([^"]+)"/)?.[1];
      if (v && v !== ctx.BUILD) { localStorage.removeItem(RUN_KEY); location.reload(); return; }
    } catch { /* bygger stadig */ }
  }
  localStorage.removeItem(RUN_KEY);
  status("The hunt is done, but the site hasn't updated yet – reload in a few minutes.", run, false);
}
