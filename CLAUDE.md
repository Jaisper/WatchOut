# CLAUDE.md

Watch Out – en privat ursamling som statisk site. Indhold som data i `content/`, bygget af Python til
`_site/` og publiceret på GitHub Pages ved push til `main`.

## Arbejdsgang (spec-driven)
1. Læs `.specify/memory/constitution.md` – den går forud for alt andet.
2. Ny feature: opret `specs/NNN-kort-navn/` med `spec.md` → `plan.md` (inkl. Constitution Check) → `tasks.md`,
   før der skrives kode. Brug `/speckit.*`-kommandoerne, hvis Spec Kit er installeret (`specify init --here --ai claude`).
3. Implementér task for task, og markér `[X]` i `tasks.md`.
4. Rene indholdsændringer (nyt ur, solgt ur, rettelser) kræver ingen spec – brug `/add-watch` og `/retire-watch`.
   Samleren tilføjer og redigerer selv ure på sitet – **Add a watch** (`#/add`, specs/004) og **✎ Edit** (`#/edit/<slug>`,
   specs/005, inkl. flyt til/fra arkiv, og slet ur, specs/012) – som committer direkte til `main` ("Nyt ur:/Ret ur:/Arkivér ur:/Slet ur: … (via sitet)").
   Hent altid (`git pull`), før du arbejder videre.

## Regler
- Indhold ligger i `content/` – aldrig i `site/app.js` eller Python. Skema: `specs/001-wordpress-migration/data-model.md`.
- Opfind aldrig fakta: ukendt model/år/kaliber forbliver tomt. Ret ikke samlerens ratings eller tekster uden at blive bedt om det.
- Sitet er på engelsk; specs, CLAUDE.md og commit-beskeder på dansk; kode på engelsk.
- Kør `python -m watchout validate` og `pytest -q` før commit.
- Al tekst i frontend går gennem `html```-templates (escaping). Brug kun `raw()` til HTML fra vores eget build.
- Ingen tredjeparts-scripts, tracking eller bundler (constitution IV–V).
- Billeder: læg originalen i `media/ÅÅÅÅ/MM/`, max 1400 px på længste led, JPEG q≈80
  (`python scripts/add_photo.py <fil>` gør det). Thumbnails laves af buildet.
- Slet eller omdøb en side → tilføj den gamle slug i `content/redirects.yaml`. Ny PDF → post i `documents.yaml` og i et emne i `library.yaml`. Ny artikel → i et emne.
- Kør ikke `scripts/import_wordpress.py` igen – den overskriver manuelle rettelser (specs/001 T-09).

## Struktur
- `content/collection.yaml` – samlingen (én post pr. ur)
- `content/pages/<slug>.md` – ur-sider (`kind: watch`) og artikler (`kind: article` → guides i et Library-emne)
- `content/library.yaml` – Library-emner (specs/006): guides, PDF'er, videoer, interaktive sites, tips og links pr. emne
- `content/documents.yaml` – PDF'er (skal stå i et emne); `content/redirects.yaml` – gamle slugs → ny placering
- `content/site.yaml` – titel, repo og forsidetekst
- `content/claude-rating.yaml` – Claudes rating pr. ur (specs/007, fra samlerens Excel); ret kun tal efter ny vurdering.
  Nye ure fra sitet får automatisk en første rating (`review: auto`) af `.github/workflows/claude-rating.yml` med
  `/rate-watch` (specs/010); rang og score beregnes af `python -m watchout rerank`
- `hunt/` – DBA-jægeren (specs/008): `searches.yaml` (søgeprofiler), `reports/`, `results.json` (vises på sitet) og `seen.json`;
  kommandoen er `/dba-hunt` (kræver dba-mcp). Kan startes fra sitet (Library › Buying & DBA hunt, specs/009) via
  `.github/workflows/dba-hunt.yml`, som committer `hunt/` til `main` ("DBA-jagt … (via sitet)")
- `sell/<id>.json` – DBA-annoncer med versioner (specs/014). `/sell-watch` skriver `sell/<id>.draft.json`, som
  `.github/workflows/dba-sell.yml` lægger til (`watchout add-sale-version`); samleren retter og gemmer nye versioner på
  sitet (**Sell on DBA**). Sitet opretter aldrig selv annoncen på DBA
- `media/` – billeder og PDF'er (alle skal bruges – testes)
- `src/watchout/` – `content.py` (indlæsning + validering), `build.py` (statisk site), `cli.py`
- `site/` – frontend: `index.html`, `app.css` (designsystem), `app.js` (router, visninger, palette), `manifest.webmanifest`,
  `sw.js` og `icon-*.png` (installérbar app med Install-knap, specs/013), `favicon.svg` og
  `apple-touch-icon.png` (logoet øverst til venstre),
  `add.js` (tilføj/redigér ur: formular, billedskalering, commit via GitHub API – indlæses kun på `#/add` og `#/edit`),
  `hunt.js` (start DBA-jagten og følg kørslen – kun for ejeren),
  `sell.js` (Sell on DBA, `#/sell/<id>`, specs/014 – kun for ejeren)
- `scripts/import_wordpress.py` – engangsmigrering (specs/001); `scripts/add_photo.py` – nyt billede
- `tests/` – indhold og build
- `.github/workflows/` – `ci.yml` (validate + tests på PR), `pages.yml` (build + deploy fra `main`), `dba-hunt.yml` (specs/009),
  `claude-rating.yml` (specs/010) og `dba-sell.yml` (specs/014)

## Kommandoer
```bash
pip install -e ".[dev]"
python -m watchout validate          # validér indhold
python -m watchout serve             # byg og se på http://localhost:8000
pytest -q
```
