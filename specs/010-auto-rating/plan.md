# Plan – 010

- `src/watchout/rating.py`: `unrated()`, `rerank()` og `rerank_file()`. CLI: `watchout unrated` og `watchout rerank --note`.
- `content.py`: validerer `review` (deep/individual/auto) og `confidence`.
- `.claude/commands/rate-watch.md`: instruks til agenten (specs/007-metoden, kalibrering, kun claude-rating.yaml).
- `.github/workflows/claude-rating.yml`: push på collection.yaml og workflow_dispatch → find → `claude -p "/rate-watch <ids>"`
  → kun claude-rating.yaml ændret → rerank → validate + pytest → commit, push og `gh workflow run pages.yml`.
- `site/app.js`: review-linjen viser "Automatic first rating".

## Constitution Check
- II (ingen opfundne fakta): instruksen forbyder det. Usikkerhed giver `confidence: low`.
- IV–V (ingen tredjeparts-scripts i sitet): alt kører i GitHub Actions; sitet er uændret statisk.
- Samlerens ratings og tekster røres ikke; jobbet afviser ændringer i andre filer.
