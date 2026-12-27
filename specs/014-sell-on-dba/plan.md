# Plan – 014

## Dele
- `.claude/commands/sell-watch.md` – `/sell-watch <id>`: læs ur, side, rating og billeder, søg priser med dba-mcp,
  skriv `sell/<id>.json`.
- `.github/workflows/dba-sell.yml` – `workflow_dispatch` med input `watch`. Samme opsætning som dba-hunt.yml
  (fastlåst dba-mcp, Claude Code). Tjekker at kun `sell/<id>.json` er ændret, validerer udkastet med
  `python -m watchout check-sale`, committer "DBA-annonce: <id> (via sitet)" til `main`. Ingen genudgivelse af
  sitet er nødvendig – sitet henter udkastet via GitHub API.
- `src/watchout/sell.py` – `check_draft(data, watch_ids)` (skema + regler R8) og CLI `check-sale <fil>`.
- `site/sell.js` – salgssiden `#/sell/<slug>` (kun ejer): hent udkast (contents API, no-store), start og følg
  jobbet (som hunt.js), vis overskrift/brødtekst/pris/sammenlignelige/billeder, Kopiér, Save photos
  (`navigator.share` med filer), Open DBA (`https://www.dba.dk/create-item/start`).
- `site/app.js` – knap **Sell on DBA** ved ✎ Edit; rute `#/sell/`; auto-opdatering og træk-ned springes over på `#/sell`.

## Format – `sell/<id>.json`
```json
{"id": "...", "created": "YYYY-MM-DD", "headline": "≤70 tegn", "body": "dansk brødtekst, \n\n mellem afsnit",
 "price": {"ask": 2500, "low": 2000, "high": 3000, "confidence": "low|medium|high", "reasoning": "kort, dansk"},
 "comparables": [{"title": "...", "price": 2400, "url": "https://www.dba.dk/..."}],
 "category": "Ure", "images": ["media/..."]}
```

## Constitution Check
- II Opfind intet: R2/R3 i kommandoen; validering kan ikke tjekke fakta, men samleren læser udkastet før brug.
- IV–V Ingen tredjepart i frontend: sitet taler kun med api.github.com (som før) og linker til DBA.
- Indhold i `content/` urørt; `sell/` er arbejdsfiler, ikke sitets indhold.
