# Plan – 002 Samlingen som oplevelse

## Arkitektur
- `src/watchout/build.py` læser og validerer indhold, renderer Markdown → HTML (inkl. rige blokke),
  laver WebP-thumbnails (480 px, kvadratisk beskåret) og skriver `_site/`:
  `data/index.json` (samling, sideoversigt, ressourcer, site) + `data/pages/<slug>.json`.
- `site/` (index.html, app.css, app.js) er frontend: vanilla ES-modul, hash-router, `html```-tagged
  templates med escaping (samme mønster som AI-Governance `web/static/app.js`).
- Ruter: `#/` samling (filtre i query), `#/w/<id>` ur, `#/p/<slug>` side (omdirigerer til `#/w/` hvis
  uret er i samlingen), `#/timeline`, `#/brands`, `#/knowledge`, `#/archive`, `#/links`, `#/about`.

## Designsystem
AI-Governance' komponenter (topbar, kort, KPI, chip, togglechip, seg, grid-tabel, overlay, toast)
med urmager-palet: `--brand #12202e` (midnatsblå urskive), `--accent #c9a35b` (messing), papirbaggrund
`#f6f4ef`, serif-overskrifter. Rating-farver: +A guld-gradient, A grøn, B stålblå, C grå. Hver
bevægelsestype har en farve (`--t-*`). Mørk tilstand via `prefers-color-scheme` og `data-theme`.

## Constitution Check
- IV Statisk ✔ – ingen bundler, ingen tredjeparts-JS.
- V Privatliv ✔ – ingen analytics; youtube-nocookie efter klik.
- VI Tilgængelighed ✔ – tastatur, fokus, reduced motion, kontrast i begge temaer.

## Verifikation
`pytest` + manuel/automatisk røgtest med Playwright af alle ruter i 1440×900 og 390×844, lys og mørk.
