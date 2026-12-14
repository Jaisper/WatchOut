# Plan – 007 Claudes rating

## Constitution Check
| Princip | Hvordan |
|---|---|
| I Indhold som data | `content/claude-rating.yaml`; buildet hænger `claude` på hvert ur i index.json |
| II Opfind intet | Tal ordret fra samlerens Excel; matchet på mærke/model/år/kaliber (164/164, egen rating stemmer for alle); kun kommentarer oversat |
| IV–V Ingen tredjepart | Vanilla JS/CSS |
| Test | Dækning, entydig rang, formel, index-form |

## Ændringer
- `content.py`: `claude` indlæses og valideres. `top75` giver fejl.
- `build.py`: `watches[].claude` og `claude_method` kommer med i index.
- `app.js`:
  - `claudeMark` og `claudeCard`;
  - sortering `claude`;
  - facet `claude` (25/50/75);
  - tabelkolonne.
- `add.js`: `top75` er ude af rækkefølgen og udkastet.
- `app.css`: `.claudecard`.
