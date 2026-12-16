# Plan – 009 DBA-jagt fra sitet

## Constitution Check (1.2.0)
- I Indhold som data: emnet markeres med `hunt: true` i `library.yaml`; resultatet er genereret data i `hunt/`, ikke
  i JS/Python. ✔
- II Samlerens stemme: jobbet må kun ændre `hunt/` (håndhæves i workflowet); `content/` røres ikke. ✔
- III Valideret før publicering: `validate` tjekker `hunt/results.json` (skema, formel, DBA-links); jobbet kører
  `validate` + `pytest` før commit. ✔
- IV Statisk: ingen server. Ejerens browser kalder api.github.com for at starte jobbet (udvidelse af 1.1.0-undtagelsen
  → constitution 1.2.0). Ingen tredjeparts-scripts. ✔
- V Privatliv: samme token i localStorage, nu med Actions: Read and write. Claude-nøglen er en GitHub-secret.
  Annoncetekst escapes; URL'er begrænses til https://www.dba.dk/. ✔
- VI UX: knap og status med tastatur, `aria-live` på status. ✔
- VII Deterministisk build: `results.json` indlæses som data. ✔

## Arkitektur
- `.github/workflows/dba-hunt.yml`: `workflow_dispatch` (input `focus`, `max_price` – valideres, sendes via env),
  `concurrency: dba-hunt`. Trin:
  1. checkout uden credentials;
  2. dba-mcp fastlåst på commit;
  3. Claude Code;
  4. `claude -p "/dba-hunt …"` med `--allowedTools` (kun filværktøjer og de fire DBA-værktøjer) og `--permission-mode dontAsk`;
  5. vagt: kun `hunt/` ændret;
  6. validate + pytest;
  7. commit og push til main;
  8. `gh workflow run pages.yml`, fordi push med GITHUB_TOKEN ikke starter andre workflows.
- `.claude/commands/dba-hunt.md`: skriver også `hunt/results.json`; springer `git pull` over uden shell.
- `src/watchout/content.py`: indlæser og validerer `hunt/results.json` (valgfri). `build.py`: `index.hunt`.
- `site/hunt.js` (lazy, kun for ejeren på emnet): dispatch, find kørslen, poll status hvert 15. s, vent på ny build-version.
  Genbruger `gh`/`connect` fra `add.js`.
- `site/app.js`: sektionen "DBA hunt" (resultatliste for alle). `app.css`: `.hunt*`.

## results.json
```json
{ "date": "2026-12-16", "focus": null, "max_price": null,
  "threshold": { "score": 60.0, "watch": "Seiko Shogun Titanium SBDC007" },
  "searches": 31, "seen": 643, "opened": 27, "report": "hunt/reports/2026-12-16.md",
  "candidates": [{ "id": "25669762", "title": "…", "url": "https://www.dba.dk/…", "price": 10500,
    "market": { "median": 10500, "low": 10500, "high": 10500, "n": 1 }, "rank": 2, "score": 83.75,
    "h": 9, "s": 7, "k": 9, "confidence": "medium", "why": "…", "flags": ["…"], "duplicate": false,
    "new": true, "price_drop": null }],
  "close": [{ "id": "…", "title": "…", "url": "…", "price": 1000, "score": 60.0, "note": "…" }],
  "rejected": "616 not opened: …" }
```
