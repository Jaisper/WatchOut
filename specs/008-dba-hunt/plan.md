# Plan – 008 DBA-jæger

## Constitution Check
- I Indhold som data: søgninger i `hunt/searches.yaml`; `content/` røres ikke (R10). ✔
- II Samlerens stemme: agenten ændrer ingen ratings eller tekster; den kun estimerer for kandidater. ✔
- III Validering: ingen ændring af skema eller build; `validate` og `pytest` kører uændret. ✔
- IV Statisk site: intet nyt i browseren; agenten kører i Claude Code på samlerens maskine. ✔
- V Privatliv: dba-mcp kører lokalt; søgning kræver intet login. `hunt/seen.json` og rapporter forbliver lokale
  (rapporterne kan committes, hvis samleren vil). ✔

## Arkitektur
- `.claude/commands/dba-hunt.md` – agenten (prompt + arbejdsgang). Bruger `dba_filters`, `dba_search`,
  `dba_get_listing` og `dba_price_check` fra dba-mcp eller dk-mcp. Den har kun brug for read-only-værktøjer.
- `hunt/searches.yaml` – søgeprofiler afledt af, hvad der scorer højt i den nuværende top 50 (hi-beat 36.000,
  tidlig elektrisk/stemmegaffel/quartz, tidlige automatiske kronografer, chronometre, Certina DS, microrotor m.m.).
- `hunt/README.md` – installation af MCP'en og brug.
- `.gitignore`: `hunt/seen.json`.

## Hvorfor ikke en planlagt GitHub Action
(specs/009 tilføjer en Action, der kun startes ved klik på sitet: et menneske er stadig i løkken, og der er ingen tidsplan.)
Det ville være systematisk indsamling fra DBA uden et menneske i løkken, og det ville kræve en API-nøgle i repoet.
dba-mcp har bevidst ingen baggrunds-polling, og vi følger samme linje.
