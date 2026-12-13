# Plan – 006 Library efter emne

## Constitution Check
| Princip | Hvordan |
|---|---|
| I Indhold som data | Emner i `content/library.yaml`; frontend har ingen indholdstekst |
| II Opfind intet | Links, tips og projekter flyttet ordret. Guide-resumé = samlerens egen tekst eller titler fra guiden |
| III Gamle links lever | Tidligere faner og `documents/<id>` omdirigeres. `redirects.yaml` peger på nye mål |
| IV–V Ingen tredjepart/bundler | Vanilla JS/CSS; ikoner er inline SVG |
| Test | Validering af emner, `guide_info`, index og sitemap testet |

## Ændringer
- `content.py`:
  - indlæser `library.yaml` (`topics`, `topic_ids`);
  - validerer emner;
  - `resolve_target` kender `#/library`, `#/library/<emne>` og `#/library/doc/<id>`;
  - `resources` udgår.
- `build.py`:
  - `guide_info()` giver resumé, dækker-liste og antal;
  - `build_library()` → `index.library`;
  - sitemap pr. emne;
  - dokument-bagudlinks på `#/library/doc/<id>`.
- `app.js`:
  - `renderLibrary` laver forside og søgning;
  - `renderTopic` laver emnesiden;
  - guide-brødkrumme går til emnet;
  - paletten har emner og nye dokument-links.
- `app.css`: emnekort, piller, linkrækker og søgeresultater. De gamle `.tabs` er fjernet.
