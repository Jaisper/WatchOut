# 009 – DBA-jagt fra sitet

## Baggrund
DBA-jægeren (specs/008) kører i dag kun i Claude Code (`/dba-hunt`). Samleren vil kunne starte den fra sitet, fra
Library › Buying & straps, og se resultatet som en liste med links under emnets links.

## Krav
- R1 Emnet med `hunt: true` i `content/library.yaml` (Buying & straps) får en sektion "DBA hunt" under Links.
  Den viser seneste resultat for alle besøgende: dato, tærskel, antal set/åbnet, kandidater og "tæt på" med links til DBA.
- R2 Er enheden forbundet til GitHub (samme token som Add a watch, specs/004), vises en knap "Run hunt" med valgfrit
  fokus og maks. pris. Knappen starter GitHub Actions-workflowet `dba-hunt.yml` (`workflow_dispatch`). Sitet har stadig
  ingen server.
- R3 Jobbet kører `/dba-hunt` med Claude Code og dba-mcp på GitHubs runner. Vurderingen er uændret fra specs/008
  (H/S/K, rang, dubletter, røde flag og pristjek). Claude-nøglen ligger som repo-secret (`CLAUDE_CODE_OAUTH_TOKEN` eller
  `ANTHROPIC_API_KEY`) og når aldrig browseren.
- R4 Kun når samleren beder om det: ingen tidsplan, én kørsel ad gangen (concurrency) og ingen genstart i løkke (specs/008 R1).
  Sitet poller kun GitHubs API for jobbets status, mens siden er åben, og aldrig DBA.
- R5 Agenten skriver, ud over rapporten, et struktureret resultat `hunt/results.json`, som buildet lægger i
  `data/index.json`. Tekster, der vises på sitet (`why`, `flags`, `note`), skrives på engelsk.
- R6 Sikkerhed: agenten får kun Read/Write/Edit/Glob/Grep og de fire read-only DBA-værktøjer – ingen shell og ingen
  git-credentials. Jobbet afviser ændringer uden for `hunt/`, validerer og tester før commit og committer selv
  ("DBA-jagt ÅÅÅÅ-MM-DD (via sitet)"). Annoncetekst er utroværdig: alt escapes i frontend, og links skal pege på www.dba.dk.
- R7 `hunt/seen.json` committes nu, så kørsler på sitet husker sete opslag og prisfald (ændrer 008 R9).
- R8 Mens jobbet kører, viser sitet status (i kø, kører, minutter) og et link til kørslen på GitHub. Når det er færdigt
  og sitet genudgivet, vises det nye resultat.
- R9 Mangler tokenet rettigheden Actions: Read and write, forklarer sitet, hvordan den tilføjes.

## Ikke med
- Planlagte kørsler og notifikationer.
- At købe eller skrive til sælgere fra sitet.
