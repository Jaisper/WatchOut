# Watch Out – a world of watches

En privat ursamling – vintage Certina, Seiko, Omega, Longines, Zenith og mange flere – med samlerens
egne tekster, fotos, artikler om urværker og historie, tekniske manualer og links.

Tidligere WordPress (watchout.onlinewebshop.net), nu **indhold som data** i dette repo, bygget til et
hurtigt statisk site på GitHub Pages og vedligeholdt med Claude Code efter spec-driven development.

## Sitet
- **Collection** – søg og filtrér på rating, bevægelse, årti, mærke og AI Top 75; gitter eller tabel; delbare links
- **Watch** – galleri med lightbox, rating, specifikationer, links, hele teksten, relaterede ure, ←/→
- **Timeline**, **Brands**, **Archive** (tidligere ejede)
- **Library** – ordnet efter emne (historie, sådan virker et ur, datering, service, Seiko, Omega, køb, mærker) med guides, PDF'er, videoer, links og søgning på tværs
- **Add a watch** (`#/add`) og **✎ Edit** – tilføj, ret eller flyt et ur til arkivet direkte fra mobilen; gemmes som et commit i repoet
- **⌘K / Ctrl K** søger overalt · lys/mørk tilstand · mobil

## Kom i gang
```bash
pip install -e ".[dev]"
python -m watchout serve      # http://localhost:8000
pytest -q
```

## Tilføj et ur
Med Claude Code: `/add-watch Seiko 6139 Pogue, 1972, Cal 6139B, Automatic, A + foto.jpg`

I hånden: `python scripts/add_photo.py foto.jpg`, tilføj en post i `content/collection.yaml`
(evt. en side i `content/pages/`), kør `python -m watchout validate`, commit og push. Sitet opdateres
automatisk.

Solgt et ur? `/retire-watch <id>` – det flytter til Arkivet med sin tekst.

## Struktur
| Mappe | Indhold |
|---|---|
| `content/` | samlingen, sider (Markdown), links, site-tekster |
| `media/` | fotos (≤1400 px) og PDF'er |
| `site/` | frontend (vanilla JS/CSS, ingen build) |
| `src/watchout/` | validering og statisk build |
| `specs/`, `.specify/` | specs, planer, tasks og constitution |
| `.claude/commands/` | Claude Code-kommandoer (`/add-watch`, `/retire-watch`) |

## Publicering
`.github/workflows/pages.yml` validerer, tester, bygger og udruller ved push til `main`.
Første gang: *Settings → Pages → Source: GitHub Actions*.
